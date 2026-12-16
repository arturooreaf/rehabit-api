# 0003 · Revocable sessions

**Status:** accepted · 2026-12-10

## Context

Login used to return one JWT valid for one hour. A JWT cannot be cancelled:
after a logout, or if someone stole it, it kept working until it expired.
There was no way to close a session from the server.

## Decision

Two tokens and a `sessions` table:

| Piece                                            | Lives in                                                         | Lasts                          |
| ------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------ |
| Access token (JWT with `userId` and `sessionId`) | `Authorization: Bearer`; the frontend keeps it in `localStorage` | 15 minutes                     |
| Refresh token `<sessionId>.<secret>`             | `httpOnly` cookie, path `/auth`                                  | 7 days from login              |
| `sessions` row                                   | PostgreSQL, with only the SHA-256 of the secret                  | until it expires or is revoked |

- `POST /auth/login` opens the session. `POST /auth/refresh` gives a new
  access token and **rotates** the refresh token. `POST /auth/logout` sets
  `revoked_at`.
- An old refresh token of a live session means a copy exists: the session is
  revoked.
- The middleware only verifies the JWT, **without a database query**. The
  price: a revoked session keeps its current access token for at most 15
  minutes.

## Alternatives

- **Check the session on every request.** Instant revocation, but one query
  per request. Discarded for now: 15 minutes is acceptable, and avoiding a
  query per endpoint was an explicit goal.
- **Refresh token in `localStorage`.** Simpler for the frontend, but any
  script that runs on the page could steal a token that lasts days. The
  `httpOnly` cookie is out of reach of JavaScript.
- **One long JWT (as before).** Cannot be revoked.

## Consequences

- The frontend must call `/auth/refresh` (with `credentials: "include"`) when
  it gets a 401, and `/auth/logout` when the user logs out.
- In production the frontend and the API are on different sites: the cookie
  uses `SameSite=None; Secure`, and CORS keeps `credentials: true` with an
  explicit origin.
- Changing a user's role will be able to revoke their sessions, so the new
  role arrives with the next login.
- **Accepted risk: an access token outlives its logout.** After
  `POST /auth/logout`, or after the session is revoked for a reused refresh
  token, the last access token keeps opening the protected routes until it
  expires: at most 15 minutes. Whoever holds it can read and change that
  physio's patients in that window. It is accepted because closing it
  needs the query per request discarded above; if it ever stops being
  acceptable, `authMiddleware` checks `sessionId` against the `sessions`
  table, and the token already carries it.
- Because the cookie is `SameSite=None` in production, `/auth/refresh` and
  `/auth/logout` reject an `Origin` outside `CORS_ORIGIN` (`403
origin_not_allowed`); otherwise any site could make the browser refresh
  or log out the user.
- The cookie's `Expires` is the session's `expires_at`: a refresh rotates
  the secret but never extends the 7 days.
