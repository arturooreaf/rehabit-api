# 0004 · Grace window for the previous refresh token

**Status:** accepted · 2026-12-16

## Context

[ADR 0003](0003-revocable-sessions.md) rotates the refresh token on every
`POST /auth/refresh` and revokes the session when an old token comes back,
because that means a copy exists. But an old token also comes back without
any attacker: two tabs refresh at the same moment, or the response with the
new cookie is lost on a bad connection. Then the real user was logged out.

## Decision

The `sessions` row keeps the hash of the **previous** token and the moment
of the rotation (`previous_refresh_token_hash`, `rotated_at`). For **30
seconds** after a rotation, the previous token is still accepted:

- the API answers with a new access token, but **does not rotate again** and
  does not send a new cookie;
- `POST /auth/logout` with the previous token also closes the session.

After 30 seconds, the previous token counts as reused and the session is
revoked, as before.

## Alternatives

- **No grace.** Simpler, but it logs out real users in normal situations.
- **Only coordinate the tabs in the frontend.** Helps, but does not cover a
  lost response.
- **A longer window.** More comfortable, but it gives a stolen token more
  time.

## Consequences

- Accepted risk: for 30 seconds, a copy of the previous token can get an
  access token. It cannot rotate the session or take the cookie.
- The rotation is atomic (`UPDATE … WHERE refresh_token_hash = $old`): if
  two requests race, one rotates and the other falls into the window.
