# 0008 · Protections around login

**Status:** accepted · 2026-12-16

## Context

The login is the most attacked endpoint: password guessing, and checking
which emails have an account.

## Decision

- **Passwords** are stored only as bcrypt hashes (cost 10).
- **Rate limit:** 5 failed logins every 15 minutes per **IP and email**
  together; successful ones do not count. Registration has 5 per 15
  minutes and the whole API 100 per 15 minutes per IP.
- **Same time either way:** when the email does not exist, the API still
  compares the password against a dummy bcrypt hash, so the response time
  does not reveal which emails are registered. The message is the same
  `invalid_credentials` in both cases.
- **JWT pinned to HS256** when signing and when verifying, so a token cannot
  choose a different algorithm.
- **Logs** redact passwords, tokens and cookies.

## Alternatives

- **Rate limit only by IP.** Many users behind one IP (a clinic, a phone
  operator) would block each other.
- **Rate limit only by email.** An attacker could lock any account out.

## Consequences

- The limits live in memory: with more than one server they will need a
  shared store (Redis).
- The rate limit needs the real client IP, so `TRUST_PROXY` must be right
  behind a proxy (see [ADR 0009](0009-http-hardening.md)).
