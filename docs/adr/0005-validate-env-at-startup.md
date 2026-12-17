# 0005 · Validate the environment at startup

**Status:** accepted · 2026-12-16

## Context

The API reads its configuration from environment variables. A missing or
wrong one (`JWT_SECRET=hola`, a broken `DATABASE_URL`) used to show up late,
in the middle of a request, with an error that did not name the variable.

## Decision

`src/common/config/env.ts` validates all variables with a zod schema when
the process starts, and the rest of the code imports only the typed `env`:

- Empty values count as missing, so `.default()` applies to them.
- Text becomes its real type: `PORT` a number, `TRUST_PROXY` a boolean or
  a number, `CORS_ORIGIN` a list of URLs.
- `JWT_SECRET` must have at least 32 characters.
- If anything is wrong, the server does not start and lists every problem.

## Alternatives

- **Read `process.env` where needed.** Errors appear late and every reader
  repeats the conversions.
- **Check only that they exist.** Misses wrong formats.

## Consequences

- A bad deploy fails at once, with a clear message, before serving traffic.
- `.env.example` lists the names and the schema is the single source of
  truth for their format.
