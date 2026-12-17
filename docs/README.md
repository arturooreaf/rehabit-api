# Project documentation

Index of all the documentation. If you do not know where to start, start
here.

---

## Understanding the project

| Document                             | What for                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`architecture.md`](architecture.md) | The layers, what each one does and is forbidden to do, the full journey of a request, and the main design trade-offs                                                           |
| [`openapi.yaml`](openapi.yaml)       | The API specification. **Do not move it:** `src/app.ts` reads it on startup with `path.join(__dirname, "../docs/openapi.yaml")`; if it is not there, the server does not start |

---

## Decisions (ADRs)

| Document                                                                             | What for                                                                     |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [`adr/0001-layered-modules.md`](adr/0001-layered-modules.md)                         | Why each feature is a module with routes, controller, service and repository |
| [`adr/0002-plain-sql-with-pg.md`](adr/0002-plain-sql-with-pg.md)                     | Why hand-written SQL with `pg` and migrations instead of an ORM              |
| [`adr/0003-revocable-sessions.md`](adr/0003-revocable-sessions.md)                   | Why sessions use a short access token, a rotated refresh cookie and a table  |
| [`adr/0004-refresh-grace-window.md`](adr/0004-refresh-grace-window.md)               | Why the previous refresh token still works for 30 seconds                    |
| [`adr/0005-validate-env-at-startup.md`](adr/0005-validate-env-at-startup.md)         | Why the environment is validated with zod before the server starts           |
| [`adr/0006-owner-isolation.md`](adr/0006-owner-isolation.md)                         | Why every query filters by owner and another owner's record answers 404      |
| [`adr/0007-error-format.md`](adr/0007-error-format.md)                               | Why every error is `{ code, message }` and a 500 hides its details           |
| [`adr/0008-login-protections.md`](adr/0008-login-protections.md)                     | How login resists password guessing and email enumeration                    |
| [`adr/0009-http-hardening.md`](adr/0009-http-hardening.md)                           | Security headers, trusted proxy and origin check                             |
| [`adr/0010-external-services-in-common.md`](adr/0010-external-services-in-common.md) | Why email lives in `src/common/` and not in a module                         |

---

## Day-to-day reference

| Document                                         | What for                                                                                                              |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| [`reference/commands.md`](reference/commands.md) | Every project command: startup, quality checks, tests, database, Git, dependencies, and what to do if something fails |
| [`reference/api.md`](reference/api.md)           | Guide to using the endpoints, with request and response examples                                                      |
| [`reference/testing.md`](reference/testing.md)   | The automated test suite (Jest) and a manual test sequence with `curl`                                                |
| [`postman/`](postman/)                           | Exported Postman collection. Excluded from Prettier in `.prettierignore`                                              |

---

## Layout of this folder

```
docs/
├── README.md              this index
├── architecture.md        how it is built on the inside
├── openapi.yaml           API specification (DO NOT MOVE)
├── postman/               exported collection
└── reference/             day-to-day reference
    ├── commands.md
    ├── api.md
    └── testing.md
```

---

## Known documentation debt

- `reference/api.md` and the manual section of `reference/testing.md`
  overlap: both explain how to try the endpoints by hand with `curl`. They
  should be merged into one, or each should state clearly what it covers.
