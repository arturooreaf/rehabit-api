# Project architecture

> How the API is built on the inside: which layers there are, what each one
> does, what it is forbidden to do, and how a request travels from the moment
> it comes in until it goes out. Written to be **defended**, not just looked
> up.

---

## 1. First things first: this is NOT hexagonal architecture

It is worth making this clear from the start, because the `infra/` folder
often makes people assume otherwise.

What you have is a **layered architecture**, with an `infra/` folder that
nods to the hexagonal idea. They are not the same:

|                                              | Layered architecture (this project)                                                                              | Hexagonal (ports and adapters)                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| How the service calls the repository         | `import * as patientRepository from "./infra/repositories/patient.repository"` — imports **the concrete module** | The service depends on an **interface** (`PatientRepository`), and someone injects the implementation |
| If tomorrow you swap Postgres for MongoDB    | you touch the service, because it points straight at the file                                                    | you do not touch the service: you write another adapter that fulfils the same interface               |
| Can the service be tested without a database | only by replacing the whole module with `jest.mock` (which is what the unit tests do)                            | yes, you pass it a fake repository                                                                    |

**Is this approach wrong?** No. For an API of this size, hexagonal would be
over-engineering: you would add interfaces and a dependency injection layer to
solve a problem (switching databases) that you do not have. Layered is a
legitimate decision and it is what most Express APIs of this size look like.

**What you cannot do is call it hexagonal.** If you are asked, the good
answer is: _"it is a layered architecture with a strict separation of
responsibilities; the `infra/` folder isolates data access, but there is no
dependency inversion, so it is not hexagonal in the proper sense"_.

---

## 2. The layer diagram

```mermaid
graph TD
    A["server.ts<br/>only calls listen"] --> B["app.ts<br/>mounts middlewares and routers"]
    B --> C["Global middlewares<br/>cors, json, logger, rateLimit"]
    C --> D["Module router<br/>patient.routes.ts"]
    D --> E["authMiddleware<br/>who are you?"]
    E --> F["validate(zod schemas)<br/>is the data valid?"]
    F --> G["Controller<br/>speaks HTTP"]
    G --> H["Service<br/>business logic"]
    H --> I["Repository<br/>the ONLY one that touches SQL"]
    I --> J[("PostgreSQL")]
```

The golden rule: **each layer only talks to the one right below it.** A
controller never calls `pool.query`. A repository never knows what an HTTP
status code is.

### What each layer does and what it is FORBIDDEN to do

| Layer           | Example file            | Its job                                        | What it is forbidden to do                     |
| --------------- | ----------------------- | ---------------------------------------------- | ---------------------------------------------- |
| **Startup**     | `server.ts`             | open the port                                  | anything else (it is 8 lines)                  |
| **Application** | `app.ts`                | mount middlewares and routers, export `app`    | open the port — that is why the tests work     |
| **Middlewares** | `auth.middleware.ts`    | check before working; `next()` or cut it short | business logic                                 |
| **Routes**      | `patient.routes.ts`     | map URL + method → controller                  | contain logic                                  |
| **Controller**  | `patient.controller.ts` | read `req`, turn an outcome into a status code | SQL, knowing how a patient is stored, `catch`  |
| **Service**     | `patient.service.ts`    | business rules, business logs, outcomes        | touching `req`/`res`, knowing HTTP exists      |
| **Repository**  | `patient.repository.ts` | **the only one that runs SQL**                 | deciding status codes or business rules        |
| **Types**       | `patient.types.ts`      | describe the shape of the data                 | nothing, it does not run (emits no JavaScript) |

---

## 3. The types layer: who uses it and why

`types/patient.types.ts` does nothing at runtime — TypeScript erases types
when compiling. Their value is that **they are the contract between layers**:

```ts
export interface Patient {
  // what the repository returns
  id: number;
  name: string;
  age: number;
  diagnosis: string | null;
  ownerId: number;
}

// what GOES IN to create one: no id and no ownerId
export type CreatePatientInput = z.infer<typeof createPatientSchema>;
```

Three different types for the same concept, and that is deliberate:

- `Patient` — what already exists in the database. It has an `id` because the
  database generated it.
- `CreatePatientInput` — what the client sends to create one. It does **not**
  have an `id` (it does not exist yet) or an `ownerId` (the server sets it
  from the token, not the client: if it came from the body, anyone could
  create patients on behalf of another practitioner).
- `UpdatePatientInput` — every field optional, because a `PATCH` is a partial
  update.

The input types are `z.infer` of the zod schemas, so the controller receives
exactly what `validate()` parsed.

> **The naming boundary is in the repository.** Inside the SQL string it is
> `owner_id` (column name, snake_case). Everywhere else, the JSON of the API
> included, it is `ownerId` (camelCase). Each repository lists its columns
> explicitly (never `SELECT *`), types the raw result as a snake_case `Row`
> interface and turns it into the domain type with a mapper (`toPatient`,
> `toAppointment`, `toUser`, `toSession`). A column added to the table
> reaches the API only when someone adds it to the mapper on purpose.

---

## 4. Full journey of an authenticated request

This is the `POST /patients` case with a valid token and valid data:

```mermaid
sequenceDiagram
    participant C as Client
    participant M as Global middlewares
    participant R as patient.routes
    participant A as authMiddleware
    participant V as validate(createPatientSchema)
    participant Ctrl as Controller
    participant S as Service
    participant Repo as Repository
    participant DB as PostgreSQL

    C->>M: POST /patients + Bearer token + body
    M->>M: traceId, helmet, cors, express.json(), rateLimit
    M->>R: enters the /patients router
    R->>A: router.use(authMiddleware)
    A->>A: jwt.verify(token, JWT_SECRET, HS256 only) + zod on the payload
    A->>R: req.user = { userId, sessionId } and next()
    R->>V: middleware of the POST route
    V->>V: zod parses the body (types, lengths, trim, unknown fields dropped)
    V->>Ctrl: req.body = parsed body and next()
    Ctrl->>Ctrl: ownerId = requireUserId(req)
    Ctrl->>S: createPatient(req.body, ownerId)
    S->>Repo: create(input, ownerId)
    Repo->>DB: INSERT ... RETURNING ...
    DB->>Repo: the created row
    Repo->>S: toPatient(row)
    S->>S: logger.info("Patient created")
    S->>Ctrl: Patient
    Ctrl->>C: 201 + patient JSON
```

### The order of the global middlewares, and why it matters

In `app.ts`, this is the actual order:

1. `requestLogger` — generates the `traceId`, puts it in the `X-Trace-Id`
   header and starts the `AsyncLocalStorage`. **First**, so every request
   gets one: also a body the JSON parser rejects and a visit to `/docs`.
2. `/docs` — Swagger UI, with its own `helmet` whose Content-Security-Policy
   does not force `https` (the docs are opened over plain `http` locally).
3. `helmet()` — security headers for every API response.
4. `corsMiddleware` — CORS headers.
5. `express.json()` — turns the text body into an object. **If this came
   after the routes, `req.body` would be `undefined` everywhere.**
6. `cookieParser()` — reads the refresh cookie for `/auth`.
7. `generalLimiter` — limit of 100 requests per 15 min.
8. The routes.
9. `routeNotFound` — after every router, so it only answers what none of
   them matched: `404 route_not_found` as JSON instead of Express's HTML
   page.
10. `errorHandler` — last, because an error handler is only reached if
    something blows up before it (see [Errors](#errors)).

### Where authorization lives, and why in two places

- **Authentication** (_who are you?_) → `authMiddleware`, mounted with
  `router.use()` on the whole router. It protects **every** route of the
  module at once. That is why a single 401 test per router covers all its
  routes. Behind it, controllers read the caller with `requireUserId(req)`
  instead of checking `req.user` again: if a route ever forgets the
  middleware, that call throws and the request ends in a 500, never in a
  query run without an owner.
- **Authorization** (_can you touch THIS patient?_) → in the SQL of the
  repository. Every query on owned data carries the caller's id:
  `WHERE id = $1 AND owner_id = $2` for patients. Appointments have no
  owner column of their own, so their queries join the appointment's
  patient and filter by `p.owner_id`. It cannot live in a generic
  middleware because it depends on the row, and it should not live in the
  controller as a read followed by a write: between the two, the row can
  change, and every new query would have to remember the check.

When the filter matches nothing, the repository returns `undefined` (or
`false` for a delete), the service turns it into `{ outcome: "not_found" }`
and the controller answers `404 patient_not_found`. It cannot tell, and does
not try to tell, whether the row does not exist or belongs to someone else:

```
401 (no token)  →  400 (invalid id or body)  →  404 (not found for you)
```

> Answering 403 for another user's patient would confirm that the id
> exists, which lets anyone with an account count and probe the clinic's
> patients. A single 404 leaks nothing.

Creating an appointment follows the same rule: the `INSERT ... SELECT` only
inserts when the patient belongs to the caller, and otherwise the API
answers `404 patient_not_found`.

---

## 5. The whole CRUD, route by route

| Method   | Route           | Route middlewares                              | What the repository does                                                 | Response          |
| -------- | --------------- | ---------------------------------------------- | ------------------------------------------------------------------------ | ----------------- |
| `GET`    | `/patients`     | auth                                           | `SELECT ... WHERE owner_id = $1`                                         | 200 + array       |
| `GET`    | `/patients/:id` | auth + `validate(params)`                      | `SELECT ... WHERE id = $1 AND owner_id = $2`                             | 200 / 400 / 404   |
| `POST`   | `/patients`     | auth + `validate(createPatientSchema)`         | `INSERT ... RETURNING`                                                   | 201 + the patient |
| `PATCH`  | `/patients/:id` | auth + `validate(params, updatePatientSchema)` | `UPDATE ... SET <sent fields> WHERE id = $1 AND owner_id = $2 RETURNING` | 200 / 400 / 404   |
| `DELETE` | `/patients/:id` | auth + `validate(params)`                      | `DELETE WHERE id = $1 AND owner_id = $2`                                 | 204 / 400 / 404   |

### Input validation

Every route that takes input mounts `validate()` from
`common/middlewares/validate.middleware.ts` with the zod schemas of its
module (`<module>.schemas.ts`). The middleware:

- parses `req.params`, `req.body` and `req.query` (each only when the route
  gives a schema for it), and on success **replaces them with the parsed
  values**: strings trimmed, emails lowercased, ids turned into numbers,
  unknown fields dropped. Controllers never see raw input. Express 5 makes
  `req.query` a getter with no setter, so the parsed query is set as an own
  property of the request instead of assigned. No route reads a query today.
- on failure answers `400 { "code": "invalid_input", "message": "Invalid
input", "details": [{ "path", "message" }] }` with every issue of params,
  body and query together. The rejected value is never echoed back, so a
  password cannot end up in a response.
- types its handler with the schemas' output, so a route does not compile if
  its controller expects something the schemas do not produce. The input
  types (`CreatePatientInput`, `LoginInput`...) are `z.infer` of the schemas.

The limits come from the database: string lengths match the `varchar`
columns, and ids (`common/id.schema.ts`) must be plain decimal digits that fit
an `integer` column, so `1.5`, `0x10`, `1e3` or `-3` answer 400 instead of
reaching SQL.

### Errors

Every error the API sends has the same body, built by `sendError()` in
`common/http/errors.ts`:

```json
{ "code": "patient_not_found", "message": "Patient not found" }
```

`code` is a stable `snake_case` string from the `ErrorCode` union, the same
list as the `Error` schema in `openapi.yaml`. Clients branch on the code; the
message is for people and may change. `invalid_input` also carries
`details`.

Expected results are not exceptions. A service returns an **outcome union**
and the controller maps each outcome to a status and a code:

```ts
const result = await patientService.getPatientById(req.params.id, ownerId);
if (result.outcome === "not_found") {
  return sendError(res, 404, "patient_not_found", "Patient not found");
}
res.status(200).json(result.patient);
```

The compiler only lets the controller read `result.patient` after the
`not_found` case is handled. Services throw only for failures nobody
expects (the database is down, a bug), and controllers have **no
`try/catch`**: Express 5 sends a rejected promise to `errorHandler`, which

- passes the error on to Express when the response has already started
  (`res.headersSent`), because only Express can close it cleanly;
- answers `400 invalid_json` and `413 payload_too_large` for the errors
  `express.json()` tags as `entity.parse.failed` and `entity.too.large`,
  since those are the client's fault;
- logs everything else with its trace id and answers
  `500 internal_error` with a fixed message, so no SQL, stack or driver
  message ever reaches the client.

The 401s come from `authMiddleware` (`not_authenticated`, `invalid_token`)
and from `/auth/refresh` (`session_expired`); the 403 from the origin check
of `/auth/refresh` and `/auth/logout` (`origin_not_allowed`); the 429s from
the rate limiters (`too_many_requests`).

> **Contract change for the app.** Error bodies used to be
> `{ "error": "..." }`. The front end decides on the status (401 for wrong
> credentials or an ended session, 409 for a taken email), never on the old
> `error` text. Where it shows a message to the user, it reads `message` and
> falls back to `error`, so it works with both shapes. New client code
> should branch on `code`.

### Two repository details you need to be able to explain

**1. The list is filtered in SQL, not in JavaScript.**

```sql
SELECT id, name, age, diagnosis, owner_id
  FROM patients
 WHERE owner_id = $1
 ORDER BY id
```

You do not fetch every patient and then filter with `.filter()`. You fetch
only yours. With 10 rows it makes no difference; with 100,000 it is the
difference between an API that responds and one that falls over.

**2. The partial `PATCH` only writes the fields that were sent.**

```sql
UPDATE patients
   SET age = $3, diagnosis = $4   -- built from the keys of the body
 WHERE id = $1 AND owner_id = $2
RETURNING id, name, age, diagnosis, owner_id
```

`buildSetClause()` in `database/set-clause.ts` walks a fixed map of field to
column written in the repository (`{ name: "name", age: "age", diagnosis:
"diagnosis" }`) and adds `column = $n` only for the fields the parsed body
has. Column names cannot be bound parameters, so only names from that map
ever reach the SQL text; every value is still a `$n` parameter.

A missing field keeps its value and a field sent as `null` is set to `NULL`,
which is how a client clears a diagnosis or a reason. The older
`SET diagnosis = COALESCE($5, diagnosis)` could not tell "not sent" from
"set to null", so nothing could ever be cleared. The `RETURNING` lists the
same columns as every `SELECT`, so the `PATCH` answers the whole patient,
`ownerId` included.

---

## 6. The authentication flow, separately

`/auth` is the only module without `authMiddleware` — it would be absurd to
require a token to ask for a token.

```mermaid
graph LR
    A["POST /auth/register"] --> B["bcrypt.hash(password, 10)"]
    B --> C["INSERT INTO users"]
    C --> D["201 without the password"]

    E["POST /auth/login"] --> F["SELECT user by email"]
    F --> G["bcrypt.compare"]
    G --> H["INSERT INTO sessions<br/>(hash of the refresh secret, 7 days)"]
    H --> I["200 + access token (15 min)<br/>+ refreshToken cookie"]

    J["POST /auth/refresh"] --> K["SELECT session by id"]
    K --> L["alive and the secret matches?"]
    L --> M["UPDATE: new hash (rotation)"]
    M --> N["200 + new access token<br/>+ new cookie"]

    O["POST /auth/logout"] --> P["UPDATE sessions SET revoked_at = now()"]
    P --> Q["204 + cookie cleared"]
```

Sessions are revocable (see [ADR 0003](adr/0003-revocable-sessions.md)): the
access token is a short JWT checked without touching the database, and the
refresh token lives in an `httpOnly` cookie that only goes to `/auth`. An old
refresh token coming back revokes the whole session, because it means
someone kept a copy.

Two security decisions live in there:

- **The password never leaves.** The repository returns the full `User` with
  `passwordHash`, but the service turns it into a `UserView` (`id`, `email`,
  `name`) with `toUserView()` and that is what reaches the controller. The `UserView` type
  **exists precisely to make it impossible** to leak the hash by accident.
- **The same error for an unknown email and a wrong password.** Both cases
  return `401 invalid_credentials`. If you said "that email does not
  exist", you would be confirming which emails are registered at a clinic.
  The same goes for the time: an unknown email still runs `bcrypt.compare`
  against a fixed dummy hash of the same cost, so it does not answer
  ~100 ms faster than a wrong password.

Each route has its own limiter, stricter than the `generalLimiter` of the
rest of the API:

- `loginLimiter`: 5 **failed** attempts per 15 min (`skipSuccessfulRequests`),
  counted per **IP + email** (trimmed and lowercased). Physios behind the
  same clinic router do not lock each other out; `generalLimiter` still caps
  how many emails one IP can try.
- `registerLimiter`: 5 attempts per IP per 15 min, **successful ones
  included**, because a script that registers accounts is precisely the
  one that succeeds.
- `/auth/refresh` has no limiter of its own: its secret is 256 random bits
  that cannot be guessed, a reused one revokes the session, and a tight
  limit would only log out a physio with several tabs open.

**One address is one account.** The schemas trim and lowercase the email,
and the `users` table has a unique index on `lower(email)`, so
`Laura@example.com` and `laura@example.com` cannot both register. Two
registrations of the same email at the same time can both pass the
`findByEmail` check; the index lets only one `INSERT` through, and the
service turns the other one's unique violation (`23505`) into the same
`409` instead of a 500.

The password must be 8 to 72 bytes long at register: bcrypt ignores every
byte after the 72nd. Login only requires a non-empty password, so accounts
created before a rule changes can still log in.

---

### Security at the edges

| Measure                          | Where                                     | Why                                                                                                                                                                                                                          |
| -------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration parsed once        | `common/config/env.ts`                    | zod validates every variable at startup (`JWT_SECRET` of 32+ characters, URLs, `TRUST_PROXY`). A wrong value stops the process with the names of the bad variables, never their values                                       |
| `trust proxy` from `TRUST_PROXY` | `app.ts`                                  | Defaults to `false`. Trusting a proxy that is not there lets any client choose its IP with `X-Forwarded-For` and get a fresh rate limit on every request. On Render it is `1`                                                |
| `helmet()`, no `X-Powered-By`    | `app.ts`                                  | Strict CSP, HSTS, `nosniff`, no framing; and no advert of the framework. Only `/docs` gets a relaxed CSP                                                                                                                     |
| Pinned JWT algorithm             | `auth.middleware.ts`, `auth.service.ts`   | Signed and verified only with `HS256`, so a token cannot pick how it is checked. The payload is parsed with zod (`userId` positive integer, optional `sessionId` uuid)                                                       |
| Origin check                     | `common/middlewares/origin.middleware.ts` | The refresh cookie is `SameSite=None` in production, so another site could make the browser POST it. `/auth/refresh` and `/auth/logout` answer `403 origin_not_allowed` to a foreign `Origin`                                |
| Session-bound cookie             | `auth.controller.ts`                      | The cookie's `Expires` is the session's `expires_at`, not 7 days from each refresh, so the browser drops it when the server would refuse it anyway                                                                           |
| Log redaction                    | `common/logger.ts`                        | Passwords (also nested), tokens, `Authorization`, `Cookie`, `Set-Cookie`, password and refresh-token hashes and the PostgreSQL `err.detail` (which quotes the values) are redacted. Emails are never logged: the `userId` is |

---

## 7. The cross-cutting pieces

| Piece                    | File                        | What it solves                                                                                                                               |
| ------------------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Connection pool**      | `database/pool.ts`          | The single place that decides which database to talk to, via `DATABASE_URL`. Switching databases **never** needs code changes                |
| **Configuration**        | `common/config/env.ts`      | Loads `.env` or `.env.test` depending on `NODE_ENV`, and **validates on startup**: if a variable is missing, the app does not start          |
| **Trace ID**             | `common/context.ts`         | `AsyncLocalStorage` carries a unique id per request, so a whole request can be followed across the logs                                      |
| **Logger**               | `common/logger.ts`          | Pino. `debug` level in development, `info` in production, with secrets redacted                                                              |
| **Typing of `req.user`** | `common/types/express.d.ts` | `declare global` + _declaration merging_ to add `user` to Express's `Request`                                                                |
| **Error body**           | `common/http/errors.ts`     | `sendError()` and the `ErrorCode` union: every error leaves as `{ code, message }`, so no handler can invent another shape                   |
| **Email**                | `common/email/email.ts`     | `sendEmail()` through Resend. No route: only services call it with a fixed message, so no client can send an email from the clinic's address |

---

## 8. Known architecture debt

These are not oversights: they have been identified and can be defended as
such.

1. **The service imports the concrete repository** (the point from section 1:
   there is no dependency inversion). Practical consequence: the service can
   only be unit-tested without a real database by replacing the repository
   module with `jest.mock`, not by passing it a fake.
2. **`/docs` is public in production.** A conscious decision for a portfolio
   project; in a real healthcare API it would sit behind authentication.
3. **An access token outlives its logout by up to 15 minutes.**
   `authMiddleware` does not query the session, so a revoked session's last
   JWT keeps working until it expires. Accepted in
   [ADR 0003](adr/0003-revocable-sessions.md).

---

## 9. Design FAQ

**Why do you separate `app.ts` from `server.ts`?**
Because importing `app.ts` does not open any port. That is what lets
supertest send requests to the in-memory application during the tests,
without starting a real server.

**Why is the repository the only one that touches SQL?**
To have a single place to look when something database-related fails, and so
that changing a query does not force you to touch business logic. It is also
what makes it possible (in the future) to switch database engines by touching
a single layer.

**Why does `ownerId` not come in the body?**
Because the client cannot be trusted. It comes from the token, which is
signed with a secret only the server knows. If it came from the body, anyone
could create patients on behalf of another practitioner.

**Why 404 and not 403 when the patient belongs to someone else?**
Because 403 confirms that the id exists. With 404 for both cases, another
user cannot tell a missing patient from someone else's, so ids cannot be
probed. It also keeps the check in one place, the SQL `WHERE`, instead of a
read in the controller followed by a write that could race with it.

**What happens if the database goes down?**
`pool.query` throws, the rejected promise travels from the repository through
the service and the controller to `errorHandler`, which logs it with
`logger.error` and its trace id and answers `500 internal_error` — with no
internal details, which is correct: the details go to the log, not to the
client.
