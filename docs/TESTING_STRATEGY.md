# WorkSpace — Testing Strategy

Status: Draft v1 (kickoff). Checked against the Phase 0 implementation in Step 0.11, the Phase 1 implementation in Step 1.13, and the Phase 2 implementation in Step 2.6.

Tests are written in the same vertical slice as the feature. A slice is not done until its tests run in CI.

## 1. Test types and why each exists

| Type | Tool | Tests | Why it is useful | Cost |
|------|------|-------|------------------|------|
| Unit | Vitest | Pure functions: permission rules, date logic (overdue), sort allowlist mapping, Zod schemas | Fast (ms), pinpoints the broken rule | Cheap; cannot catch wiring or SQL bugs |
| Database integration | Vitest + real PostgreSQL | Repository functions, migrations, constraints, transactions, locks | SQL is code; only a real Postgres proves it (mocks would only test our assumptions) | Seconds; needs Docker |
| API integration | Vitest + Supertest + real PostgreSQL | HTTP status codes, validation, authentication, authorization, tenant isolation, error format | Tests the contract clients rely on, through all backend layers | Seconds |
| Component | Vitest + React Testing Library (jsdom) | Forms (validation messages, submit), lists (loading/empty/error), permission-dependent UI | Tests behavior the user sees, by role and label, not implementation details | Fast |
| End-to-end | Playwright | A few critical journeys in a real browser against real API and DB | Proves the integrated system works | Slow and more brittle; keep few |

The shape is a "testing trophy": most confidence comes from API and database integration tests, a solid base of unit tests, focused component tests, and a small number of end-to-end tests.

## 2. What we deliberately do not mock

- **PostgreSQL**: integration tests run against a real database (Docker locally, a service container in CI). Mocking `pg` would hide SQL errors, constraint behavior, and transaction bugs.
- **Our own modules**: API tests go through routes → controllers → services → repositories.

We do mock: the email sender (assert "a reset email was sent to X"), the clock where time matters, and the network in web tests. Phase 1 and Phase 2 use a stubbed `fetch` so tests run the real API client, schema parsing, and React Query hooks without a new dependency. Revisit MSW if tests start duplicating substantial request routing or fixtures.

## 3. Test database approach

- A separate database `workspace_test` in the same Docker Postgres. Locally, `docker/postgres/init.sql` creates it when the volume is first created. In CI, the workflow creates it with `psql`, because a GitHub Actions service container does not run init scripts.
- Migrations run once before the test suite. `npm run db:migrate` migrates `DATABASE_URL` (the `workspace` database). `npm run db:migrate:test` migrates `TEST_DATABASE_URL` (`workspace_test`) with the same files in `apps/api/migrations`. CI runs both before `npm test`.
- Each test file starts from a clean state (truncate tables) and creates only the data it needs. Phase 1 and Phase 2 tests insert fixture rows directly or register users through HTTP. Named factories such as `createUser()` and `createOrgWithOwner()` are still not added. API test files run one at a time, because they share `workspace_test`.
- Tests do not depend on each other or on execution order.

Alternative considered: Testcontainers (a fresh Postgres container per test run). Cleaner isolation, but slower and more moving parts on Windows. Revisit if shared-database tests become flaky.

## 4. Required scenarios per area

Happy paths alone are not enough. Each slice includes the relevant rows below.

| Area | Must test |
|------|-----------|
| Authentication | Register success; duplicate email (any case) → 409; weak/missing fields → 422; login wrong password and unknown email → identical 401; logout invalidates session server-side; expired session → 401; cookie flags (`HttpOnly`, `Secure` in prod, `SameSite`) |
| Authorization | Each role against each protected action from the permission matrix, including "member cannot delete project", "admin cannot remove owner", last-owner rule |
| Tenant isolation | For **every** tenant-scoped endpoint: a user of org B requesting org A's resource → 404, and org A's data never appears in org B's lists. Phase 2 covers `GET /organizations` (another user does not see the organization), and `GET` and `PATCH /organizations/:orgId` (a user outside the organization gets 404, not 403). Later tenant-scoped endpoints still need the same test. |
| CSRF | Unsafe request without the required header or with a foreign `Origin` → 403 |
| Validation | Missing, wrong type, too long, unknown sort field, page size > 100 → 422 with Problem Details |
| Projects | Create; duplicate name in same org → 409 but allowed in another org; due date before start → 422; archived project rejects task creation |
| Task assignment | Assign to project member; assign to non-member or other org's user → 422/404; removing member unassigns tasks |
| Concurrent updates | Two PATCHes with the same `version`: first succeeds, second → 409; two simultaneous invitation acceptances → exactly one membership |
| Transactions / DB failure | Force the activity insert to fail → task change is rolled back; database unavailable → `/health/ready` returns 503 with the health JSON body (`status: "error"`, `checks.database: "down"`, not `problem+json`) while `/health/live` stays 200; database unavailable on a business endpoint → 500 Problem Details without leaking internals |
| Pagination / filtering | Page boundaries, total count, stable ordering with ties, combined filters, search escaping of `%` and `_` |
| Rate limiting | The 21st login attempt in a minute from the same connection IP → 429. Proxy-aware and per-email limits are tested in Phase 10. |

## 5. End-to-end journeys (Playwright)

Kept to the journeys whose failure would mean the product is broken:

1. Register → create organization → create project → create task → see it on the dashboard.
2. Admin invites a user → user accepts → user sees the project only after being added.
3. Member changes a task status and comments → activity shows it.
4. Forgot password → email in Mailpit → reset → log in.
5. Accessibility smoke: key pages pass automated axe checks (`@axe-core/playwright`).

## 6. Coverage policy

Coverage is reported, not used as a target. A coverage percentage says which lines ran, not whether behavior was checked. The review question is: "which scenario in section 4 does this PR cover?"

## 7. Where tests run

| Stage | Runs |
|-------|------|
| Developer machine | Watch mode for the package being changed |
| Pull request CI | Format check, lint, type check, then one `npm test` (Vitest projects for `contracts`, `api`, `web`) that runs unit, component, database and API integration tests together against a Postgres service container |
| Main branch / pre-deploy | Above. Playwright journeys start in Phase 10; Phase 1 verified the auth screens in a real browser by hand. Phase 2 verified create, reload, switch, and rename in a real browser by hand. |
| After staging deploy | Smoke tests: health check, log in as seeded user, list projects |
