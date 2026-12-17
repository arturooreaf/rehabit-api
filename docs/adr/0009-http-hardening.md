# 0009 · HTTP hardening

**Status:** accepted · 2026-12-16

## Context

Express by default announces itself (`X-Powered-By: Express`), sends no
security headers, and behind a proxy (Render) sees the proxy's IP instead of
the client's.

## Decision

- `helmet()` adds the security headers (`Content-Security-Policy`,
  `X-Content-Type-Options`, `Strict-Transport-Security`…). `/docs` gets a
  CSP adjusted to Swagger UI.
- `x-powered-by` is disabled.
- `trust proxy` comes from `TRUST_PROXY`: `false` by default, `1` on Render.
  Only then does Express read the client's IP from `X-Forwarded-For`.
- The request logger runs first, so even rejected requests are logged.
- `/auth/refresh` and `/auth/logout` reject an `Origin` outside
  `CORS_ORIGIN` (`403 origin_not_allowed`).

## Alternatives

- **Always trust the proxy.** Locally, anyone could fake `X-Forwarded-For`
  and dodge the rate limit.
- **Write the headers by hand.** Easy to miss one; helmet keeps them up to
  date.

## Consequences

- A wrong `TRUST_PROXY` in production makes every user share one IP in the
  rate limit.
