# 0001 · Layered modules

**Status:** accepted · recorded 2026-12-17

## Context

An Express app can put everything in the route handler: read the body, run
SQL, decide and answer. It works for one endpoint, but the rules get mixed
with HTTP and SQL, nothing can be tested alone, and every endpoint ends up
doing the same things in a slightly different way.

## Decision

Each feature is a module in `src/modules/<feature>/` with four layers, and
a request always crosses them in this order:

| Layer      | Does                                                    | Never does                |
| ---------- | ------------------------------------------------------- | ------------------------- |
| routes     | path, method and the middlewares (auth, validation)     | logic                     |
| controller | reads `req`, calls the service, maps its result to HTTP | SQL, business rules       |
| service    | the business rules; answers with an `outcome`           | `req`/`res`, status codes |
| repository | the SQL of one table, and maps rows to TypeScript       | decisions, HTTP           |

What several modules share lives in `src/common/` (config, logger, errors,
middlewares) and the connection pool in `src/database/`.

## Alternatives

- **Everything in the route handler.** Fewer files, but untestable and
  repetitive once there are a few endpoints.
- **Folders by type** (`controllers/`, `services/`…). Common in tutorials,
  but one change touches folders far apart. By feature, a change stays in
  one folder.

## Consequences

- Services return results like `{ outcome: "not_found" }` instead of
  throwing, and only the controller turns them into status codes.
- The service can be unit tested with a fake repository, and the repository
  with a real database (integration tests).
- More files per feature; the price is accepted for the clarity.
