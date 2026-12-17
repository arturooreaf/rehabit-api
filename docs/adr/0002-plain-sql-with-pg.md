# 0002 · Plain SQL with `pg`

**Status:** accepted · recorded 2026-12-17

## Context

The API needs PostgreSQL. The usual options are an ORM (Prisma, TypeORM,
Sequelize), a query builder (Knex) or SQL written by hand.

## Decision

SQL written by hand with the `pg` driver and one shared `Pool`
(`src/database/pool.ts`):

- Every value goes as a parameter (`$1`, `$2`), never glued into the text,
  so SQL injection is not possible.
- Each repository maps its rows (`snake_case`) to TypeScript types
  (`camelCase`).
- The schema changes only through migrations with `node-pg-migrate`
  (`src/database/migrations/`), applied the same way in development, tests
  and production.

## Alternatives

- **An ORM.** Less SQL to write, but it hides what reaches the database,
  and the goal of the project is to learn and control that SQL.
- **A query builder.** A middle ground; not needed with four tables.

## Consequences

- The queries are visible and easy to explain and optimise.
- Typing rows and mapping them is manual work in every repository.
- Partial updates need a helper (`set-clause.ts`) to build the `SET` part
  safely.
