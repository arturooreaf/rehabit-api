# 0006 · Each physio sees only their own data

**Status:** accepted · recorded 2026-12-17

## Context

Several physios share the API. Patient and appointment data is health data:
a physio must never read or change another physio's records, even by
guessing an id.

## Decision

- Every patient has an `owner_id`. Every query of the patients repository
  filters by it (`WHERE id = $1 AND owner_id = $2`), and appointments
  filter through a `JOIN` with their patient.
- The owner always comes from the verified token, never from the body or
  the URL.
- A record of another owner answers **404**, exactly like one that does not
  exist.

## Alternatives

- **Check the owner in the service after loading the row.** Easy to forget
  in one endpoint; in the `WHERE` it cannot be skipped.
- **Answer 403 for another owner's record.** It would confirm that the id
  exists, which tells an attacker what to look for.

## Consequences

- The isolation is tested in the integration tests of each repository.
- When roles arrive (reception, admin), this rule will widen per role, and
  that will be a new ADR.
