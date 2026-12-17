# 0010 · External services live in `common/`

**Status:** accepted · 2026-12-16

## Context

The API sends emails through Resend. It started as a module in
`src/modules/email/`, but it has no routes, no table and no rules of its
own: other modules will just use it (password reset, email verification,
reminders).

## Decision

Clients of external services live in `src/common/<service>/`. For email:

- `resend.client.ts` creates the client with the key from `env`.
- `email.ts` exposes `sendEmail(message)`, which answers
  `{ outcome: "sent", id }` or `{ outcome: "rejected" }` and logs the
  result.

Modules call `sendEmail()` and never the Resend SDK directly.

## Alternatives

- **A module in `modules/`.** Modules are features with routes; email is a
  tool.
- **Call Resend from each service.** Couples every service to one provider.

## Consequences

- Changing provider touches only `src/common/email/`.
- Services can be tested with a fake `sendEmail`.
