# rehabit-api

[![CI](https://github.com/arturooreaf/rehabit-api/actions/workflows/ci.yml/badge.svg)](https://github.com/arturooreaf/rehabit-api/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js_24-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

REST API behind **Rehabit**, the online schedule for a physiotherapy clinic: patients, appointments, authentication with revocable sessions and per-user data ownership.

The web client lives in [rehabit-app](https://github.com/arturooreaf/rehabit-app).

Built with Node.js, TypeScript and Express on top of PostgreSQL, using plain SQL with parameterized queries, versioned migrations and integration tests against a real database.

## Highlights

- **Layered architecture** (routes → controller → service → repository) with one folder per domain module and SQL confined to repositories.
- **Per-user data isolation** on every patient route (the list is filtered in SQL, single-patient routes check the owner) and verified by integration tests with two users.
- **Tested against a real PostgreSQL** in CI, with a guard that refuses to run unless the database name ends in `_test`.
- **Production habits:** fail-fast configuration, structured JSON logs with secret redaction, rate limiting, Docker image built on every push.

---

## Features

- **Authentication:** registration and login with **bcrypt**-hashed passwords.
- **Revocable sessions:** a 15-minute **JWT** access token plus a refresh token in an `httpOnly` cookie, rotated on every use and stored server-side as a hash. Logging out revokes the session, and reusing an old refresh token revokes it too.
- **Data ownership:** every patient belongs to the user who created it. A user can't read, update or delete another user's patients.
- **Patients and appointments:** full CRUD with partial updates (`PATCH`).
- **Transactional email** through [Resend](https://resend.com).
- **OpenAPI documentation** served with Swagger UI at `/docs`.
- **Rate limiting:** 5 attempts every 15 minutes on login and register, 100 requests every 15 minutes elsewhere.
- **Structured logging** in JSON with Pino.
- **Fail-fast configuration:** the app refuses to start if a required environment variable is missing.

## Tech stack

| Technology               | Purpose                                          |
| ------------------------ | ------------------------------------------------ |
| **Node.js + TypeScript** | Runtime and static typing (strict mode)          |
| **Express 5**            | HTTP routing and middleware                      |
| **PostgreSQL 16 + `pg`** | Relational database, parameterized SQL queries   |
| **node-pg-migrate**      | Versioned database migrations                    |
| **JWT + bcrypt**         | Authentication and password hashing              |
| **Jest + Supertest**     | Unit tests with mocks + tests on real PostgreSQL |
| **ESLint + Prettier**    | Linting and formatting                           |
| **Docker**               | Database, API image and full local stack         |
| **GitHub Actions**       | CI: lint, format, typecheck, build, tests, image |

## Architecture

The code is organized **by domain module**, and each module is split into layers that only talk to the layer next to them:

```
HTTP request
   │
   ▼
routes ─► controller ─► service ─► repository ─► PostgreSQL
          (HTTP)        (business)  (SQL)
```

- The **controller** knows HTTP: it reads the request and picks the status code.
- The **service** knows the business rules.
- The **repository** knows SQL. No other layer writes queries.

```
src/
├── server.ts                 Entry point
├── app.ts                    Express app: middleware, routes, Swagger
├── common/                   Shared code
│   ├── config/env.ts         Loads and validates environment variables
│   ├── logger.ts             Pino instance
│   └── middlewares/          auth, cors, error, logger, rate limit
├── database/
│   ├── pool.ts               PostgreSQL connection pool
│   └── migrations/           Schema history
└── modules/                  One business domain per folder
    ├── auth/
    ├── patients/
    ├── appointments/
    └── email/

test/                         One folder per module, one file per feature
├── setup-env.ts              Fake, random config for every run
├── helpers.ts                api(), bearer(), signedInAs()
├── builders.ts               aUser(), aPatient(), anAppointment()
├── mocks.ts                  Pass-through rate limiters, fake Resend
├── auth/ patients/ appointments/ emails/ app/
└── integration/              Real SQL against a *_test database
```

Dependencies always point **from modules to `common/`**, never the other way around.

## Getting started

### Option A: everything in Docker

```bash
cp .env.example .env                        # fill in the values
docker compose --profile full up -d --build
```

This starts PostgreSQL, runs the migrations and starts the API at `http://localhost:3000`.

### Option B: local development

```bash
cp .env.example .env
docker compose up -d     # only PostgreSQL
npm install
npm run migrate up
npm run dev              # http://localhost:3000, reloads on save
```

### Environment variables

| Variable                                              | Example                                           |
| ----------------------------------------------------- | ------------------------------------------------- |
| `DATABASE_URL`                                        | `postgres://user:password@localhost:5433/rehabit` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Credentials for the database container            |
| `JWT_SECRET`                                          | 32+ characters, e.g. `openssl rand -base64 32`    |
| `CORS_ORIGIN`                                         | Allowed origins, comma-separated                  |
| `RESEND_API_KEY` / `RESEND_FROM`                      | Resend credentials and sender address             |
| `PORT`                                                | Optional, defaults to `3000`                      |
| `TRUST_PROXY`                                         | Optional, `false` by default; `1` behind Render   |
| `NODE_ENV` / `LOG_LEVEL`                              | Optional; see `.env.example`                      |

They are validated once at startup: a missing or invalid one stops the API with the variable's name, never its value. Full list in [`docs/reference/commands.md`](docs/reference/commands.md#the-environment-variables).

## API

Interactive documentation at **`http://localhost:3000/docs`** (source in [`docs/openapi.yaml`](docs/openapi.yaml)).

| Method   | Endpoint            | Auth | Description                                       |
| -------- | ------------------- | :--: | ------------------------------------------------- |
| `POST`   | `/auth/register`    |      | Create a user (409 if the email exists)           |
| `POST`   | `/auth/login`       |      | Get an access token and a refresh cookie          |
| `POST`   | `/auth/refresh`     |      | Rotate the refresh cookie, get a new access token |
| `POST`   | `/auth/logout`      |      | Revoke the session and clear the cookie           |
| `GET`    | `/patients`         | Yes  | List your patients                                |
| `GET`    | `/patients/:id`     | Yes  | Get one of your patients                          |
| `POST`   | `/patients`         | Yes  | Create a patient                                  |
| `PATCH`  | `/patients/:id`     | Yes  | Update some fields                                |
| `DELETE` | `/patients/:id`     | Yes  | Delete a patient                                  |
| `GET`    | `/appointments`     | Yes  | List your patients' appointments                  |
| `GET`    | `/appointments/:id` | Yes  | Get an appointment                                |
| `POST`   | `/appointments`     | Yes  | Create an appointment                             |
| `PATCH`  | `/appointments/:id` | Yes  | Update some fields                                |
| `DELETE` | `/appointments/:id` | Yes  | Delete an appointment                             |
| `POST`   | `/emails`           | Yes  | Send an email                                     |

Protected endpoints require the header `Authorization: Bearer <token>`. `/auth/refresh` and `/auth/logout` read the refresh token from its cookie instead.

## Testing

```bash
npm test                   # both projects below
npm run test:unit          # ~1 s, no database needed
npm run test:integration   # needs PostgreSQL and .env.test
```

The suite has two Jest projects:

- **Unit:** the whole HTTP app through Supertest, with the repositories replaced by mocks (`jest.mock`). Each route is checked for its happy path, validation errors (400), missing, expired or forged tokens (401), missing resources and **other users' data** (404) and database failures that must not leak (500). Pure unit tests cover middlewares and services on their own, and the real rate limiters are tested too.
- **Integration:** the repositories' SQL against a real PostgreSQL database, plus end-to-end flows (register, log in, manage patients, two physios who can't reach each other's patients or appointments). Every test starts from empty tables, and the suite refuses to run unless the database name ends in `_test`, so it can never wipe development data.

Known gaps are written as `it.todo(...)`, so `npm test` lists what is still pending.

Locally, the integration tests read `DATABASE_URL` from `.env.test`, for example `postgres://user:password@localhost:5433/rehabit_test` (create the database once and run `DATABASE_URL=<that url> npm run migrate up`). In CI, GitHub Actions starts a PostgreSQL service container, runs the migrations and then both projects on every push.

## Security

- Passwords hashed with **bcrypt**; never stored in plain text. A login for an unknown email still runs a bcrypt compare against a dummy hash, so neither the answer nor its timing reveals which emails have accounts.
- **Short-lived access tokens** (15 minutes) signed and verified only with **HS256**, with the payload checked by zod, and **server-side sessions** that can be revoked at any time.
- **Refresh tokens stored only as SHA-256 hashes**, compared in constant time, and sent in an `httpOnly`, `SameSite` cookie scoped to `/auth` that expires with its session.
- **Origin check** on `/auth/refresh` and `/auth/logout`: a page on another site cannot make the browser use the cookie (`403 origin_not_allowed`).
- **Parameterized queries** (`$1`, `$2`) everywhere, so input is never interpreted as SQL.
- **Rate limiting**: login per IP + email (failed attempts only), register per IP (every attempt), 100 requests per IP elsewhere. `X-Forwarded-For` is only believed when `TRUST_PROXY` says a proxy is there.
- **Security headers** with helmet (CSP, HSTS, `nosniff`, no framing) and no `X-Powered-By`.
- **Logs without personal data or secrets:** passwords, tokens, cookies, hashes and PostgreSQL error details are redacted, and accounts are logged by id, never by email. Every request has an `X-Trace-Id`.
- **Every input validated with zod** before it reaches a service: types, lengths matching the database columns, ids that fit an `integer`, unknown fields dropped.
- **Errors that leak nothing:** every error is `{ code, message }` with a stable code, and a single handler answers unexpected failures with a bare `500 internal_error`.
- **CORS** restricted to the configured origins.
- **Secrets out of the code:** `.env` is git-ignored; only `.env.example` is versioned.

### How a session works

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant DB as PostgreSQL

    C->>A: POST /auth/login (email, password)
    A->>DB: create session (refresh token stored as SHA-256 hash)
    A-->>C: access token (15 min) + refresh cookie (httpOnly, until the session ends)

    Note over C,A: the access token expires
    C->>A: POST /auth/refresh (cookie)
    A->>DB: compare hash, rotate to a new refresh token
    A-->>C: new access token + new refresh cookie

    Note over C,A: an old refresh token is presented again
    C->>A: POST /auth/refresh (old cookie)
    A->>DB: hash does not match: revoke the whole session
    A-->>C: 401
```

**Trade-off:** the access token is a stateless JWT, so the auth middleware does not query the database on each request. After a logout it stays valid until it expires, at most 15 minutes. The design and the alternatives are in [ADR 0003](docs/adr/0003-revocable-sessions.md).

## Scripts

| Command                 | What it does                          |
| ----------------------- | ------------------------------------- |
| `npm run dev`           | Start the server and reload on save   |
| `npm run build`         | Compile TypeScript to `dist/`         |
| `npm start`             | Run the compiled server               |
| `npm test`              | Run the unit and integration tests    |
| `npm run test:unit`     | Run only the fast, mocked tests       |
| `npm run test:watch`    | Re-run the unit tests on save         |
| `npm run test:coverage` | Run everything with a coverage report |
| `npm run lint`          | Lint with ESLint                      |
| `npm run format:check`  | Check formatting with Prettier        |
| `npm run typecheck`     | Type-check without emitting files     |
| `npm run migrate up`    | Apply pending migrations              |
| `npm run migrate down`  | Revert the last migration             |

## Roadmap

- Roles and permissions per clinic member
- Public deployment with live API docs

## Documentation

- [`docs/architecture.md`](docs/architecture.md): layers, request lifecycle and design FAQ.
- [`docs/adr/`](docs/adr/): architecture decision records.
- [`docs/reference/`](docs/reference/): commands, API usage and testing guides.
- [`AGENTS.md`](AGENTS.md): engineering rules for contributors.

## License

[MIT](LICENSE)
