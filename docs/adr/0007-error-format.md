# 0007 · One error format

**Status:** accepted · recorded 2026-12-17

## Context

The frontend needs to tell errors apart (wrong password, email taken,
session expired) without reading English messages, which can change.

## Decision

Every error answers `{ code, message }` through `sendError`
(`src/common/http/errors.ts`):

- `code` is stable and listed in the `ErrorCode` type
  (`invalid_credentials`, `patient_not_found`…). The frontend decides by
  `code`.
- `message` is for people and may change.
- An unexpected error is logged with all its detail, but the client only
  gets `500 internal_error`: no stack, no SQL, no names.

## Alternatives

- **Only the status code.** Not enough: a 400 or a 401 can mean several
  things.
- **Send the real error message.** Leaks internals to anyone.

## Consequences

- A new kind of error means adding it to `ErrorCode`, so the compiler
  catches typos.
- The frontend translates each `code` to Spanish itself.
