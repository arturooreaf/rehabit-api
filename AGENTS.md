# Engineering rules - rehabit-api

REST API to manage **patients and appointments** for a physiotherapy clinic, with authentication and per-user data ownership. These are the rules any contributor, human or tool, follows in this repository.

How the code is today: [`docs/architecture.md`](docs/architecture.md). Decisions: [`docs/adr/`](docs/adr/).

## Naming Conventions

- Variables and functions in `camelCase`; types and interfaces in `PascalCase`
- Names say exactly what the function or variable does. Name + parameters + return type should document it
- Avoid ambiguous names: `data`, `temp`, `info`, `handleThing`, `process`
- `snake_case` in the database, `camelCase` in TypeScript. The repository translates between them
- All code in English: names, error messages, logs, commits

## Loop Preferences

- Prefer `for...of` or `for`/`while` loops over `map`, `filter`, `reduce`, `forEach` for anything beyond a simple transformation
- Loops are more explicit and easier to debug

## Global Constants

- Only use a global constant if 2+ functions or the tests use it; otherwise declare it inside the function
- Configuration only through `src/common/config/env.ts`, never a loose `process.env`
- Required variables fail at startup with a clear message and no default

## Comments

- Comments explain **why**, never **what**. Names, parameters and types explain the what
- No commented-out code

## Architecture

`routes -> middlewares -> controller -> service -> repository -> SQL`

- **routes**: path, middlewares and controller. No logic
- **middlewares**: auth, rate limits, zod validation
- **controller**: reads the validated input, calls the service, maps the outcome to a status and a body. No SQL, no business rules, **no `try/catch`** (Express 5 forwards rejected promises to the error handler)
- **service**: business rules. Returns **outcome unions** for expected results (`{ outcome: "not_found" }`); throws only for unexpected failures. No `req`/`res`, no SQL
- **repository**: the only layer with SQL. Parameterized queries, explicit columns, maps rows to `camelCase` types
- `src/common/` is cross-cutting (config, logger, context, generic middlewares) and **never imports from a module**
- A module may call another module's **service**, never its repository
- Modules today: `auth`, `patients`, `appointments`
- External services with no route of their own live in `src/common/` (email: `src/common/email/`), and only services call them

## Stack

- Node 24 + TypeScript (strict) + Express 5, CommonJS
- `pg` with hand-written, parameterized SQL. **No ORM**
- Migrations with `node-pg-migrate` as `.ts` files in `src/database/migrations/`
- zod for input and environment validation
- Pino for logs, bcrypt for passwords, JWT for access tokens, Resend for email
- Jest + supertest; integration tests against a real PostgreSQL
- ESLint + Prettier (double quotes, semicolons, width 80)

## Non-Negotiable Requirements

- **Isolation per user lives in the SQL**: every query on owned data filters by `owner_id`. Another user's resource answers **404**, the same as one that does not exist
- **Every error body is `{ code, message }`** with a stable `snake_case` code. 500s never expose details
- **Generic login errors**: never reveal whether an email exists. Login and register are rate limited
- **Passwords with bcrypt.** Never log a password, token, cookie or `Authorization` header. Never weaken the logger `redact`
- **Secrets only in environment variables.** Never in code, tests, CI files or commit messages
- **Every input is validated with zod** before it reaches a service
- Never `SELECT *`. New tables get `created_at`, `updated_at`, and `deleted_at` where rows can be deleted
- Applied migrations are never edited; add a new one

## Unit Tests

- Required for all new code
- Must include: happy path, edge cases (empty string, `null`, `undefined`, max length, exact limit) and creative weird cases (unicode, spaces, two requests at once)
- Test names describe the scenario: `"user B gets 404 reading user A's patient"`
- `test/<module>/` for endpoint tests with supertest and a mocked repository; `test/integration/` for real-database tests
- Isolation is checked twice: the SQL text contains `owner_id` (pool spy) and an integration test proves it
- `test/setup-env.ts` sets random secrets on each run
- Before every commit: `npm run lint && npm run typecheck && npm test`

## Commits

- Conventional Commits, one line, lowercase imperative: `feat(auth): add refresh token rotation`, `test(patients): cover reads from another owner`
- Small and atomic: usually one source file and its test
- Branch off `main` with a short kebab-case name (`feat/revocable-sessions`) and merge through a PR with green CI

## Documentation

- `docs/README.md` is the index. Keep it updated when adding a document
- When a change touches endpoints, the schema, auth or environment variables, update `docs/architecture.md`, `docs/openapi.yaml` and `docs/reference/` **in the same PR**
- Decisions go in short ADRs in `docs/adr/NNNN-title.md`: Context · Decision · Alternatives · Consequences

## Commands

```
npm run dev                # tsx watch
npm run lint               # eslint src test
npm run format             # prettier
npm run typecheck          # tsc --noEmit
npm test                   # unit + integration
npm run test:unit          # fast, no database
npm run test:integration   # real PostgreSQL
npm run test:coverage
npm run build              # tsc
npm run migrate up         # node-pg-migrate
docker compose up -d       # local PostgreSQL
```

More detail: `docs/reference/commands.md`.
