# Rehabit API — Usage and testing guide

Documentation of the API endpoints, with request and response examples to
check that they work by hand.

The examples use `curl`. They are equivalent in Postman, Insomnia or Bruno.

---

## 1. Getting started

### Requirements

- Node.js 24 or higher (the version CI and the Dockerfile use)
- Docker
- A `.env` file in the project root, based on `.env.example`

### Startup

```bash
docker compose up -d      # starts PostgreSQL
npm run migrate up        # applies the migrations
npm run dev               # starts the API
```

The API is available at `http://localhost:3000`.

Every environment variable is validated on startup. If one is missing, the
process exits with an error saying which one, instead of starting in an
inconsistent state.

### Check

```bash
docker ps
```

The `rehabit-db` container should appear with status `Up`.

```bash
curl http://localhost:3000/
```

Expected response: `Welcome to Rehabit API`

---

## 2. Authentication

The API uses **JWT**. The flow is:

1. `POST /auth/register` — creates the account
2. `POST /auth/login` — returns an access token and sets a `refreshToken`
   cookie
3. The access token is sent in the `Authorization: Bearer <token>` header on
   every other request
4. `POST /auth/refresh` — trades the cookie for a new access token
5. `POST /auth/logout` — revokes the session

The access token **expires after 15 minutes**. The session lasts **7 days
from login**: the refresh token rotates on every refresh, but the expiry does
not move, so after 7 days the user logs in again.

### 2.1 Registration

```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"Example123","name":"Demo"}'
```

**201 Created**

```json
{
  "id": 3,
  "email": "demo@example.com",
  "name": "Demo"
}
```

The response does not include the password hash. The repository returns the
full row, but the service builds a view object with only the public fields.

| Field      | Type   | Rules                                                     |
| ---------- | ------ | --------------------------------------------------------- |
| `email`    | string | A valid email, up to 100 characters. Trimmed, lowercased  |
| `password` | string | 8 characters to 72 bytes (bcrypt ignores the rest). As is |
| `name`     | string | 1 to 100 characters after trimming                        |

**400 Bad Request** if a field breaks a rule (see section 6.5).

**409 Conflict** with code `email_taken` if the email
is already registered, whatever its case: `Demo@Example.com` and
`demo@example.com` are the same account. Two registrations of the same email
at the same time also end in one `201` and one `409`.

### 2.2 Login

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"Example123"}'
```

**200 OK**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "id": 3, "email": "demo@example.com", "name": "Demo" }
}
```

**401 Unauthorized** with code `invalid_credentials`, both when the
email does not exist and when the password does not match. The response is
deliberately identical in both cases so registered users cannot be
enumerated.

**400 Bad Request** if `email` is not an email or `password` is empty. The
email is trimmed and lowercased before the lookup.

The `Set-Cookie` header of the answer carries the refresh token:
`refreshToken=<sessionId>.<secret>; Path=/auth; HttpOnly; SameSite=Lax`.
It is never in the body.

### 2.3 Using the token

To reuse it easily during a testing session:

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"Example123"}' \
  | sed 's/.*"token":"\([^"]*\)".*/\1/')
```

```bash
curl http://localhost:3000/patients -H "Authorization: Bearer $TOKEN"
```

### 2.4 Refreshing and logging out

`curl` keeps cookies in a file with `-c` (save) and `-b` (send):

```bash
curl -s -c cookies.txt -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"Example123"}'

curl -s -b cookies.txt -c cookies.txt -X POST http://localhost:3000/auth/refresh
# 200 {"token":"eyJ..."} and a NEW cookie: the old one no longer works

curl -s -b cookies.txt -c cookies.txt -X POST http://localhost:3000/auth/logout
# 204: the session is revoked; the next refresh answers 401
```

| Situation of the refresh cookie                 | Status | Error code                                    |
| ----------------------------------------------- | ------ | --------------------------------------------- |
| Missing, malformed, expired, revoked or unknown | 401    | `session_expired`                             |
| An old one (already rotated) of a live session  | 401    | `session_expired`, and the session is revoked |
| Sent from a page whose `Origin` is not allowed  | 403    | `origin_not_allowed`, and nothing is touched  |

The cookie's `Expires` is the end of the session. A refresh gives a new
cookie with the **same** date, so the browser drops it exactly when the
server would refuse it.

`/auth/refresh` and `/auth/logout` only accept an `Origin` header listed in
`CORS_ORIGIN`. A browser always sends it on a cross-site `POST`, so another
site cannot make the browser use the cookie. `curl` sends none and is not
affected.

### 2.5 Responses without a valid token

| Situation                 | Status | Error code          |
| ------------------------- | ------ | ------------------- |
| No `Authorization` header | 401    | `not_authenticated` |
| Malformed header          | 401    | `not_authenticated` |
| Invalid or expired token  | 401    | `invalid_token`     |

---

## 3. Patients

Every endpoint requires a token. Each user only sees and changes their own
patients: every query filters by the user in the token, and another user's
patient answers **404**, exactly like one that does not exist.

### List

```bash
curl http://localhost:3000/patients -H "Authorization: Bearer $TOKEN"
```

**200 OK** — array with the user's patients.

### Get one

```bash
curl http://localhost:3000/patients/1 -H "Authorization: Bearer $TOKEN"
```

**200 OK**

```json
{
  "id": 1,
  "name": "Ana Ruiz",
  "age": 34,
  "diagnosis": "Low back pain",
  "ownerId": 3
}
```

**404** with code `patient_not_found` if it does not exist or belongs
to another user. **400** if the id is not a positive whole number (`abc`,
`0`, `-3`, `1.5`, `0x10` are all refused).

### Create

```bash
curl -X POST http://localhost:3000/patients \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Ana Ruiz","age":34,"diagnosis":"Low back pain"}'
```

**201 Created** — returns the patient with its assigned `id`. The `ownerId`
comes from the token, never from the body.

**400 Bad Request** if a field breaks a rule. The `validate` middleware checks
the input before the request reaches the controller:

```bash
curl -X POST http://localhost:3000/patients \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Ana","age":"thirty-four"}'
```

```json
{
  "code": "invalid_input",
  "message": "Invalid input",
  "details": [
    {
      "path": "age",
      "message": "Invalid input: expected number, received string"
    }
  ]
}
```

| Field       | Type    | Required | Rules                              |
| ----------- | ------- | -------- | ---------------------------------- |
| `name`      | string  | Yes      | 1 to 100 characters after trimming |
| `age`       | integer | Yes      | 0 to 130                           |
| `diagnosis` | string  | No       | 1 to 100 characters after trimming |

Any other field, `ownerId` included, is ignored.

### Partial update

```bash
curl -X PATCH http://localhost:3000/patients/1 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"diagnosis":"Discharged"}'
```

**200 OK** — returns the whole patient, `ownerId` included. Only the fields
sent change; the others keep their value. Send `"diagnosis": null` to clear
the diagnosis.

**400** if the body has none of the three fields (the issue has an empty
`path`), if any of them breaks the rules of create, or if the id is not a
positive whole number.
**404** with code `patient_not_found` if it does not exist or belongs
to another user.

### Delete

```bash
curl -i -X DELETE http://localhost:3000/patients/1 \
  -H "Authorization: Bearer $TOKEN"
```

**204 No Content** — no body. **404** if it does not exist or belongs to
another user.

Deleting a patient also deletes their appointments, because of the
`ON DELETE CASCADE` constraint on the foreign key.

---

## 4. Appointments

Same structure as patients. Every endpoint requires a token. An appointment
belongs to whoever owns its patient: the list only has the appointments of
the user's patients, and another user's appointment answers **404**, like
one that does not exist.

| Method   | Route               |
| -------- | ------------------- |
| `GET`    | `/appointments`     |
| `GET`    | `/appointments/:id` |
| `POST`   | `/appointments`     |
| `PATCH`  | `/appointments/:id` |
| `DELETE` | `/appointments/:id` |

### Create

```bash
curl -X POST http://localhost:3000/appointments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"patientId":1,"date":"2026-09-15T10:30:00Z","reason":"Follow-up"}'
```

**201 Created**

```json
{
  "id": 1,
  "patientId": 1,
  "date": "2026-09-15T10:30:00.000Z",
  "reason": "Follow-up"
}
```

| Field       | Type    | Required | Rules                                                                |
| ----------- | ------- | -------- | -------------------------------------------------------------------- |
| `patientId` | integer | Yes      | A positive whole number. One of your patients                        |
| `date`      | string  | Yes      | ISO 8601 with seconds and a zone: `2026-09-15T10:30:00Z` or `+02:00` |
| `reason`    | string  | No       | 1 to 255 characters after trimming                                   |

**400** if a field breaks a rule: a date without a time zone, an impossible
date such as `2026-02-30T10:00:00Z`, or a `patientId` sent as text.

**404** with code `patient_not_found` if the patient does not exist or
belongs to another user.

`PATCH /appointments/:id` takes `date` and `reason` with the same rules, and
at least one of them. `"reason": null` clears the reason. **404** with code `appointment_not_found` and
**400** for an invalid id on the `/:id` routes, as with patients.

---

## 5. Emails

`POST /emails` sends an email through Resend. It requires a token.

```bash
curl -X POST http://localhost:3000/emails \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"to":"patient@example.com","subject":"Your appointment","text":"See you on Monday at 10:30."}'
```

**202 Accepted** with the `id` of the email: when Resend answers, the email
is queued, not delivered.

| Field     | Type   | Required | Rules                                 |
| --------- | ------ | -------- | ------------------------------------- |
| `to`      | string | Yes      | One valid email, up to 254 characters |
| `subject` | string | Yes      | 1 to 200 characters after trimming    |
| `text`    | string | Yes      | 1 to 10,000 characters after trimming |

**400** if a field breaks a rule (see section 6.5). **502** with code `email_not_sent` if the
email provider rejects it.

---

## 6. Cross-cutting behaviour

### 6.1 Rate limiting

| Scope            | Limit                                | Window |
| ---------------- | ------------------------------------ | ------ |
| `/auth/login`    | 5 **failed** attempts per IP + email | 15 min |
| `/auth/register` | 5 attempts per IP, successful too    | 15 min |
| Rest of the API  | 100 requests per IP                  | 15 min |

When exceeded, it returns **429 Too Many Requests** with code
`too_many_requests`.

The login limiter uses `skipSuccessfulRequests`, so it only counts failed
attempts: a legitimate user is not locked out for logging in repeatedly, but
a brute-force attack is. It counts per IP **and** email (trimmed and
lowercased), so two physios behind the same clinic router do not lock each
other out. Registration counts every attempt, because a script creating
accounts is the one that succeeds. `/auth/refresh` only has the general
limit: its secret cannot be guessed and a reused one revokes the session.

The IP is the one that reaches the API unless `TRUST_PROXY` says a proxy is
in front (Render: `1`). Only then is `X-Forwarded-For` believed.

Check:

```bash
for i in {1..6}; do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"demo@example.com","password":"wrong"}'
done
```

Expected output: five `401`s followed by a `429`.

> The counter lives in memory: it resets when the process restarts and it is
> not shared between instances. A deployment with several replicas would need
> an external store such as Redis.

### 6.2 CORS

The allowed origins are configured in the `CORS_ORIGIN` variable, separated
by commas.

```bash
curl -i -H "Origin: http://localhost:5173" http://localhost:3000/
curl -i -H "Origin: http://otro-dominio.com" http://localhost:3000/
```

Both requests return **200** with the full body. The difference is in the
headers: the first one includes `Access-Control-Allow-Origin` and the second
one does not.

This is the expected behaviour. CORS is enforced by the browser, not the
server: the server always responds and only states which origins are
allowed. It is the browser that stops JavaScript from a non-allowed origin
from reading the response. It is therefore no protection against clients
that are not browsers.

### 6.3 Activity log

Every request produces an entry with method, path, status code and duration:

```
[14:17:09] INFO:
    method: "POST"
    url: "/auth/login"
    status: 200
    ms: 91
```

In development the output is formatted to be readable. In production it emits
one line of JSON per event, ready to be ingested by analysis tools.

Passwords (also nested in other objects), tokens, refresh tokens, the
password and refresh-token hashes, the `Authorization`, `Cookie` and
`Set-Cookie` headers and the `detail` of PostgreSQL errors (it quotes the
offending values) are redacted automatically before being written. Emails
are never logged: the `userId` identifies the account.

Every response carries its id in the `X-Trace-Id` header, also the 400 of a
broken JSON body and the `/docs` pages, so a report from a user can be
matched to its log lines.

Invalid or expired tokens are logged at `warn` level, not `error`: they are
an expected and frequent situation, and classifying them as errors would make
it harder to find real failures.

### 6.4 Status codes

| Code | Meaning                                                 |
| ---- | ------------------------------------------------------- |
| 200  | Successful request                                      |
| 201  | Resource created                                        |
| 202  | Accepted for processing (email queued)                  |
| 204  | Successful, no content in the response                  |
| 400  | Invalid input data, or a body that is not valid JSON    |
| 401  | Not authenticated: token missing, invalid or expired    |
| 404  | The resource does not exist, or belongs to someone else |
| 404  | The route does not exist                                |
| 409  | Conflict with the current state                         |
| 413  | The JSON body is over 100 kB                            |
| 429  | Rate limit exceeded                                     |
| 500  | Internal error                                          |
| 502  | An external service (the email provider) failed         |

### 6.5 Invalid input

Every route that takes an id or a body validates it with zod before it
reaches the controller. Strings are trimmed, emails lowercased and unknown
fields dropped. When something is wrong, the answer lists every problem at
once, with the field it belongs to:

```json
{
  "code": "invalid_input",
  "message": "Invalid input",
  "details": [
    { "path": "id", "message": "Must be a positive whole number" },
    { "path": "age", "message": "Too big: expected number to be <=130" }
  ]
}
```

An empty `path` means the problem is the body as a whole, for example a
`PATCH` without any field it knows. The rejected value is never sent back.

---

### 6.6 Error responses

Every error has the same body: a stable `code` to branch on and a `message`
for people, which may change.

```json
{ "code": "patient_not_found", "message": "Patient not found" }
```

| Status | Code                    | When                                                     |
| ------ | ----------------------- | -------------------------------------------------------- |
| 400    | `invalid_input`         | The id, body or query breaks its schema (with `details`) |
| 400    | `invalid_json`          | The body is not valid JSON                               |
| 401    | `invalid_credentials`   | Login with an unknown email or a wrong password          |
| 401    | `not_authenticated`     | No `Authorization: Bearer` header                        |
| 401    | `invalid_token`         | The access token is invalid or expired                   |
| 401    | `session_expired`       | The refresh cookie is missing or its session ended       |
| 403    | `origin_not_allowed`    | Refresh or logout sent from an origin not in CORS_ORIGIN |
| 404    | `patient_not_found`     | Not one of your patients                                 |
| 404    | `appointment_not_found` | Not an appointment of one of your patients               |
| 404    | `route_not_found`       | No such path or method                                   |
| 409    | `email_taken`           | Registering an email that already has an account         |
| 413    | `payload_too_large`     | The JSON body is over 100 kB                             |
| 429    | `too_many_requests`     | A rate limit was reached                                 |
| 500    | `internal_error`        | Anything unexpected; the details are only in the log     |
| 502    | `email_not_sent`        | The email provider rejected the email                    |

Under `/patients`, `/appointments` and `/emails` the token is checked before
anything else, so an unknown path there answers 401 to a caller without one.

> Before this, error bodies were `{ "error": "..." }`. The app decides on the
> status (401, 409), and where it shows an error to the user it reads
> `message` with `error` as a fallback, so both shapes work.

---

## 7. Troubleshooting

### 500 on the endpoints that access data

If `GET /` responds correctly but every database operation returns 500, the
PostgreSQL container is not available.

The log shows the reason:

```
ERROR: Unhandled error
    err: { "message": "connect ECONNREFUSED 127.0.0.1:5433" }
```

```bash
docker ps                 # check
docker compose up -d      # start it
```

### 401 everywhere

The token has expired. Log in again (section 2.3).

### 429 on authentication

The failed-attempt limit for that email has been reached (or, for register,
the attempt limit for your IP). Wait 15 minutes or restart the process,
since the counter lives in memory.

If **every** user gets 429 at once in production, check `TRUST_PROXY`:
without it the API sees the proxy's IP for everybody.
