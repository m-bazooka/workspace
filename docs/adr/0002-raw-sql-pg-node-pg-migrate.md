# ADR-0002: Parameterized SQL with node-postgres and node-pg-migrate

- Status: Accepted
- Date: 2026-12-02

## Context

Deep understanding of SQL and relational design is an explicit learning objective. ORMs hide the SQL being executed, which makes it harder to learn joins, indexes, locking, and query plans.

## Decision

- Use `pg` (node-postgres) with a connection `Pool` and hand-written **parameterized** queries (`$1`, `$2`, ...).
- All SQL lives in `*.repository.ts` files. Repositories map `snake_case` rows to typed `camelCase` objects.
- Use node-pg-migrate with SQL-based migrations for schema changes.
- User input is never concatenated into SQL. Dynamic parts that cannot be parameters (sort column, sort direction) come from fixed allowlists.

## Alternatives considered

| Option | Trade-off |
|--------|-----------|
| Prisma / TypeORM / Drizzle (ORM) | Faster CRUD and generated types, but hides SQL; complex queries and locking still need raw SQL |
| Kysely / Knex (query builder) | Type-safe composition of dynamic filters, closer to SQL. Strong candidate to re-evaluate after the MVP |
| Pgtyped / sqlc-style type generation | Types from SQL files; adds a build step. Re-evaluate together with query builders |

## Consequences

- More code for row mapping and dynamic filter building.
- Types for query results are written by hand; integration tests against real PostgreSQL catch mismatches.
- Full control over query plans, locks, and transactions.
- Re-evaluate after Phase 8 with real experience of which pain points exist.
