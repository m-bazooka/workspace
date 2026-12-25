# WorkSpace — Development Steps

Step-by-step checklists for each phase in [ARCHITECTURE.md section 13](ARCHITECTURE.md#13-development-phases).

How this file is used:

- A phase's steps are planned here **before** the phase starts, and reviewed by Alex before any work begins.
- Boxes are ticked as work completes, so progress can be followed while it happens.
- Each step ends with a **review stop**: the step's changes are explained and reported (files, verification), and the next step starts only after approval.
- If a step changes during implementation, this file is updated in the same step and the change is noted.

Legend: `[ ]` not started · `[x]` done · ⏸ review stop

**Model per step.** The engineer working a step switches to the model named on that step before doing the work.

| Model | Steps |
|-------|--------|
| Grok 4.7 | 0.1, 0.3, 0.5, 0.6, 0.9 |
| Sonnet 5.5 | 0.2, 0.4, 0.7, 0.8, 0.10 |
| Opus 5.5 | 0.11, the Phase 0 definition of done, and the full Phase 0 review |

---

## Phase 0 — Foundation

**Status:** Done. Pull request 8 was merged to `main`.

**Goal:** An empty but professional monorepo where every quality gate already works: TypeScript strict, linting, formatting, tests, a local PostgreSQL, an API that reports its health, a web app that shows it, and CI that checks all of it on every pull request.

**Why first:** Every later feature slice relies on these tools. Adding them later means fixing hundreds of lint and type errors at once, and features built without CI have nothing to catch regressions.

**Out of scope for Phase 0:** database tables, authentication, real UI screens, AWS, and deployment.

### Step 0.1 — Tooling check and git repository

**Model:** Grok 4.7

Objective: Version control from the first file, consistent line endings on Windows, and a pinned Node version.

- [x] Pin npm for this project only (no global install). npm 12.2.3 does not support Node 24.12.0; pinned npm 11.21.3 via `packageManager`. The npm on PATH stays 9.8.1. Use `corepack npm` in this repo.
- [x] Confirm `node`, `npm`, `git`, `docker` versions and record them in the step report
- [x] `git init` with `main` as the default branch
- [x] Create `.gitignore` (node_modules, build output, `.env`, coverage, Playwright reports, OS files)
- [x] Create `.gitattributes` (`* text=auto eol=lf`) so Windows checkouts do not break shell scripts and Docker builds
- [x] Create `.nvmrc` (`24`): one source for the Node version, read by CI
- [x] First commit: existing docs + rule + these files
- [x] ⏸ Review stop

Files: `.gitignore`, `.gitattributes`, `.nvmrc`, `package.json`, `package-lock.json`

Concepts: what git tracks, why `.env` is never committed, line endings (CRLF vs LF).

### Step 0.2 — Root workspace and TypeScript configuration

**Model:** Sonnet 5.5

Objective: One root `package.json` that defines the npm workspaces and shared scripts; one strict TypeScript base config inherited by every package.

- [x] Extend the existing root `package.json` (`workspaces: ["apps/*", "packages/*"]`, `engines.node`, `type: module`). Keep `private: true` and the `packageManager` pin from step 0.1.
- [x] Install root dev dependencies: `typescript` (5.9.3; pinned to the 5.x line, since an unpinned install resolves to 7.x)
- [x] Create `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`, target ES2023)
- [x] Create root `tsconfig.json` with project references (filled in as packages are added). Uses `"include": []` instead of `"files": []`: `tsc -b` rejects an empty `files` list with no references (TS18002).
- [x] Add root scripts: `typecheck`, `build`, `test`, `lint`, `format`, `format:check` (placeholders wired up in later steps)
- [x] Verify: `corepack npm install` produces `package-lock.json`; `corepack npx tsc -b` runs
- [x] Commit
- [x] ⏸ Review stop

Files: `package.json`, `package-lock.json`, `tsconfig.base.json`, `tsconfig.json`

Concepts: npm workspaces, what each strict compiler flag catches, project references.

### Step 0.3 — ESLint and Prettier

**Model:** Grok 4.7

Objective: Automatic formatting and static analysis, configured once at the root.

- [x] Install `eslint`, `@eslint/js`, `typescript-eslint`, `prettier`, `eslint-config-prettier`, `globals`
- [x] Create `eslint.config.js` (flat config, type-aware rules, Prettier conflict rules disabled)
- [x] Create `.prettierrc.json` and `.prettierignore` (Markdown is ignored: Prettier pads tables to the print width)
- [x] Wire `lint`, `format`, `format:check` scripts
- [x] Verify: `corepack npm run lint` and `format:check` pass. A temporary `probe/probe.ts` failed both tools (`no-floating-promises`, `require-await`, and Prettier), then was deleted.
- [x] Commit
- [x] ⏸ Review stop

Files: `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `package.json` (scripts)

Concepts: linter vs formatter, why they run in CI rather than relying on editors.

### Step 0.4 — Shared contracts package and Vitest

**Model:** Sonnet 5.5

Objective: Create `packages/contracts` with its first real schema (the health response) and set up the test runner used everywhere.

- [x] Create `packages/contracts/package.json`, `tsconfig.json`, `src/index.ts`. The package also has `tsconfig.test.json` (a composite referenced project, so `tsc -b` typechecks tests and ESLint finds them); root `tsconfig.json` now uses `"files": []` plus references, and `tsconfig.node.json` covers `vitest.config.ts`.
- [x] Install `zod` in contracts; install `vitest` at the root
- [x] Define `healthResponseSchema` (status, database check, version) and its inferred type. `status: "ok"` with database `down` is rejected by a refinement.
- [x] Create root `vitest.config.ts` using Vitest projects (one per package)
- [x] Write the first unit test: valid and invalid health payloads
- [x] Verify: `npm test`, `npm run typecheck`, `npm run lint` pass. `typecheck` stays `tsc -b`; it typechecks tests through the test project reference.
- [x] Commit
- [x] ⏸ Review stop

Files: `packages/contracts/package.json`, `packages/contracts/tsconfig.json`, `packages/contracts/src/index.ts`, `packages/contracts/src/health.ts`, `packages/contracts/src/health.test.ts`, `vitest.config.ts`

Concepts: runtime validation vs TypeScript types, `z.infer`, what a unit test is.

### Step 0.5 — Local PostgreSQL and Mailpit with Docker Compose

**Model:** Grok 4.7

Objective: A reproducible local database (plus a separate test database) and a local email catcher.

- [x] Create `docker-compose.yml`: `postgres` (pinned major version, named volume, health check) and `mailpit`. Host port is 5433 because another local Postgres already publishes 5432.
- [x] Create `docker/postgres/init.sql`: creates the `workspace_test` database
- [x] Create `.env.example` with every variable documented and safe placeholder values
- [x] Create your local `.env` from it (git-ignored; never committed)
- [x] Add scripts: `db:up`, `db:down`, `db:psql`
- [x] Verify: Postgres 17.12 is healthy, `SELECT version()` works, `workspace` and `workspace_test` exist, and Mailpit answers at http://localhost:8025
- [x] Commit
- [x] ⏸ Review stop

Files: `docker-compose.yml`, `docker/postgres/init.sql`, `.env.example`, `package.json` (scripts)

Concepts: containers vs images vs volumes, port mapping, why a separate test database, environment variables.

Note: `db:down` keeps data. Removing the volume (`docker compose down -v`) deletes local data and is only run with your approval.

### Step 0.6 — API skeleton with liveness check

**Model:** Grok 4.7

Objective: An Express 5 app with configuration validation, structured logging, request IDs, consistent error responses, and `GET /health/live`.

- [x] Create `apps/api/package.json`, `tsconfig.json`
- [x] Install `express`, `pino`, `pino-http`, `helmet`; dev: `tsx`, `supertest`, `@types/express`, `@types/supertest`
- [x] `src/config/env.ts`: Zod-validated environment; process exits with a clear message on invalid config
- [x] `src/app.ts`: builds the app (helmet, request ID, HTTP logger, JSON body limit, routes, 404 handler, error handler)
- [x] `src/server.ts`: starts the server; graceful shutdown on `SIGTERM`/`SIGINT`
- [x] `src/middleware/request-id.ts`, `src/middleware/error-handler.ts` (Problem Details), `src/shared/errors.ts`
- [x] `GET /health/live` → `200`. Body is `{ status: "ok" }` from `liveResponseSchema`. It does not reuse `healthResponseSchema`, which requires a database check this route does not perform.
- [x] API tests (Supertest): live returns 200; unknown route returns 404 Problem Details with `requestId`; responses include security headers. Invalid JSON returns 400.
- [x] Verify: `npm run dev -w @workspace/api` listened on 127.0.0.1:3001; `GET /health/live` returned 200; a log line recorded the request; `PORT=nope` exited 1 before listen. Tests, typecheck, lint, and format check passed.
- [x] Commit
- [x] ⏸ Review stop

Files: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/src/config/env.ts`, `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/middleware/request-id.ts`, `apps/api/src/middleware/error-handler.ts`, `apps/api/src/shared/errors.ts`, `apps/api/src/app.test.ts`

Concepts: middleware order, why `app.ts` and `server.ts` are separate (testability), structured logs, fail-fast configuration, Problem Details.

### Step 0.7 — Database connection, readiness check, and migrations tooling

**Model:** Sonnet 5.5

Objective: Connect the API to PostgreSQL, report readiness, and set up node-pg-migrate (no business tables yet).

- [x] Install `pg`, `node-pg-migrate`; dev: `@types/pg`
- [x] `src/db/pool.ts`: pg `Pool` from config; closed on shutdown
- [x] `src/db/transaction.ts`: `withTransaction` helper (BEGIN / COMMIT / ROLLBACK)
- [x] `GET /health/ready`: runs `SELECT 1`; `200` when reachable, `503` when not
- [x] Configure node-pg-migrate (migrations directory, `DATABASE_URL`); scripts `db:migrate`, `db:migrate:down`, `db:migrate:create`
- [x] Integration tests against `workspace_test`: ready returns 200 with the database up; `withTransaction` commits on success and rolls back on a thrown error
- [x] Test the failure path: ready returns 503 when the pool cannot connect
- [x] Verify: `npm run db:migrate` creates the `pgmigrations` table; inspect it with `psql`
- [x] Commit
- [x] ⏸ Review stop

Files: `apps/api/src/db/pool.ts`, `apps/api/src/db/transaction.ts`, `apps/api/src/db/transaction.test.ts`, `apps/api/src/health/health.routes.ts`, `apps/api/src/health/health.test.ts`, `apps/api/migrations/` (`.gitkeep` only), root `package.json` (scripts), `vitest.config.ts` (loads `.env`)

Note: the `db:migrate*` scripts live on the root `package.json` because `db:up` already does. They run node-pg-migrate with `node --env-file=.env` and `--migrations-dir apps/api/migrations`; `db:migrate:create` writes SQL files. Deviations: `health.routes.ts` exports a `readinessHandler` (mounted in `createApp`) rather than a router, `DATABASE_URL` is now required by `readEnv`, and a failed `ROLLBACK` destroys the client instead of returning it to the pool.

Concepts: connection pools, liveness vs readiness, transactions and rollback, how migration tools track applied migrations.

### Step 0.8 — Web skeleton

**Model:** Sonnet 5.5

Objective: A Vite + React + TypeScript app with routing, TanStack Query, Tailwind, and shadcn/ui initialized, showing the API status through the dev proxy.

- [x] Create `apps/web` with Vite (React + TypeScript template), then remove template boilerplate
- [x] Install `react-router`, `@tanstack/react-query`; Tailwind CSS; initialize shadcn/ui (adds `components.json`, `src/lib/utils.ts`, theme CSS variables)
- [x] Add only the shadcn components this step uses (e.g. `button`, `card`)
- [x] `vite.config.ts`: proxy `/api` and `/health` to the API (same-origin, no CORS)
- [x] `src/app/router.tsx`, `src/app/providers.tsx`, `src/lib/api-client.ts`, `src/lib/query-client.ts`
- [x] A temporary status page that shows API health with loading, error, and success states
- [x] Component tests (React Testing Library + jsdom): loading, success, and error states render correctly
- [x] Verify in the browser: API running shows "API is ready" and "Database is up"; API stopped shows "API is not ready" and "Try again"; clicking Try again after the API is back returns to the ready state. The button is a real button with a focus-visible ring. An injected Tab key stayed on the document body, so the ring was confirmed from the button styles rather than from that keypress.
- [x] Commit
- [x] ⏸ Review stop

Files: `apps/web/package.json`, `apps/web/tsconfig*.json`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/components.json`, `apps/web/src/main.tsx`, `apps/web/src/index.css`, `apps/web/src/app/router.tsx`, `apps/web/src/app/providers.tsx`, `apps/web/src/lib/api-client.ts`, `apps/web/src/lib/query-client.ts`, `apps/web/src/lib/utils.ts`, `apps/web/src/components/ui/*` (generated), `apps/web/src/features/system/StatusPage.tsx`, `apps/web/src/features/system/StatusPage.test.tsx`

Note: Tailwind 4.3 (via `@tailwindcss/vite`) and shadcn CLI 4.24 (`init -t vite -b radix -p nova`, style `radix-nova`) with no `tailwind.config`. The web app has three tsconfigs (`tsconfig.json` for `src`, `tsconfig.test.json` for tests, `tsconfig.node.json` for `vite.config.ts`) and uses `module: ESNext` / `moduleResolution: bundler`. The CLI generated `import { cn } from "cn"`; it was replaced with the standard `clsx` + `tailwind-merge` helper in `src/lib/utils.ts`. The Vite bundle builds to `dist/client` so it does not collide with `tsc -b` output. The web Vitest project extends `apps/web/vite.config.ts` for the `@/` alias, and `src/test/setup.ts` registers jest-dom and cleanup.

Concepts: SPA vs server rendering, dev proxy, server state with TanStack Query, owned shadcn components, testing by role and label.

### Step 0.9 — API Dockerfile

**Model:** Grok 4.7

Objective: A small, secure production image for the API, built in CI from Phase 0 so it never silently breaks.

- [x] Create `apps/api/Dockerfile` (multi-stage: install → build → slim runtime, non-root user, `NODE_ENV=production`)
- [x] Create `.dockerignore`
- [x] Verify: `docker build` succeeds; the container, as user `node`, answers `GET /health/ready` with 200 against local Postgres through `host.docker.internal:5433`. Uncompressed image size is 556 MB (Node and Debian are most of that; `node_modules` is 120 MB).
- [x] Commit
- [x] ⏸ Review stop

Files: `apps/api/Dockerfile`, `.dockerignore`, `apps/api/tsconfig.build.json`, `packages/contracts/tsconfig.build.json`

Note: `tsc -b` stays declaration-only. The image compiles with `tsconfig.build.json`, which emits JavaScript. `@workspace/contracts` resolves to that JavaScript only when Node is started with `--conditions=production`. Inside the container the process listens on `0.0.0.0`, because `127.0.0.1` would not accept the published port.

Concepts: image layers and caching, multi-stage builds, why containers should not run as root.

### Step 0.10 — CI workflow on GitHub

**Model:** Sonnet 5.5

Objective: Every pull request is checked automatically.

- [x] Create `.github/workflows/ci.yml`: checkout → setup Node from `.nvmrc` with npm cache → `npm ci` → format check → lint → typecheck → unit/component tests → integration tests with a Postgres service container → migrations from empty DB → build web and api → Docker build (no push) → `npm audit --audit-level=high`
- [x] Add dependency review (pull requests) and CodeQL (public repository)
- [x] Create `.github/dependabot.yml` (npm, GitHub Actions, Docker; weekly)
- [x] **Your action:** create the public GitHub repository and push `main` (no secrets needed for CI). Remote is `https://github.com/m-bazooka/workspace`. The push of `a7f5b34` ran Quality gates and CodeQL successfully.
- [x] Open a first pull request to watch CI run; fix anything that fails. Pull request 7 passed Quality gates, Dependency review, and Analyze JavaScript and TypeScript.
- [x] **Your action:** enable branch protection on `main` (require PR + passing CI). The three checks above are required, and the branch must be up to date. Approving reviews are not required.
- [x] ⏸ Review stop. Pull request 7 was merged; `a11977a` on `main` passed Quality gates and CodeQL.

Files: `.github/workflows/ci.yml`, `.github/workflows/dependency-review.yml`, `.github/workflows/codeql.yml`, `.github/dependabot.yml`

Note: the repo has one `npm test` (`vitest run`), so the workflow runs unit, component, and integration tests in that single step; there is no separate integration script. CI creates `workspace_test` itself with `psql`, because a GitHub Actions service container does not run `docker/postgres/init.sql`. It also writes a runner-only `.env` so `npm run db:migrate` (which uses `node --env-file=.env`) migrates the empty database before the tests. Dependency review is its own pull-request-only workflow and cannot run on the first push of `main`. Dependabot's `docker` ecosystem covers `apps/api/Dockerfile`; `docker-compose.yml` is not covered, so its image versions (`postgres:17`, Mailpit) are updated by hand. The public repository is `m-bazooka/workspace`. The first push of `main` passed Quality gates and CodeQL. Dependency review also needs the repository dependency graph, which is now enabled. Dependabot pull requests opened before that returned 403 from the dependency review API.

Concepts: CI vs CD, quality gates, service containers, why CI uses `npm ci`, branch protection.

### Step 0.11 — Phase review and documentation sync

**Model:** Opus 5.5

Objective: Close the phase with accurate documentation and a shared understanding.

- [x] Update `README.md` "Getting started" with the real commands, now that they work. The commands were followed on a fresh clone in this step.
- [x] Update `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `TESTING_STRATEGY.md` wherever implementation differed from the plan
- [x] Tick all Phase 0 boxes here; mark Phase 0 done (each definition-of-done box below records its evidence)
- [x] End-of-phase report and learning checkpoint (in the Step 0.11 pull request description)
- [x] Plan Phase 1 steps in this file for review
- [ ] ⏸ Review stop

Files: `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`, `docs/TESTING_STRATEGY.md`, `docs/DEVELOPMENT_STEPS.md`

Note: `TESTING_STRATEGY.md` was added to this step. It said a database outage makes readiness return 500 Problem Details; the code returns 503 with the health JSON schema. The review also found that nothing migrates `workspace_test` yet. That is harmless with no business migrations, and Phase 1 step 1.1 fixes it. The work happened on branch `docs/phase-0-sync`, because `main` is protected.

### Phase 0 definition of done

**Review model:** Opus 5.5. Checked only after steps 0.1–0.11 are complete.

- [x] On a fresh clone: `npm ci`, `npm run db:up`, `npm run db:migrate`, `npm run dev` start everything. Done on 2026-12-13 in a fresh clone of `a11977a` (its own Compose project and empty volume): `corepack npm ci`, copy `.env.example` to `.env`, `db:up` (Postgres healthy, `workspace_test` created), `db:migrate` (only `pgmigrations`), `corepack npm test` (27 tests passed), then `dev -w @workspace/api` and `dev -w @workspace/web`. There is no root `dev` script: the API and the web app start with two workspace commands, as the README says.
- [x] `npm run format:check`, `lint`, `typecheck`, `test`, `build` all pass locally and in CI. Locally on 2026-12-13 at `a11977a`: all five passed (27 tests in 6 files). In CI: Quality gates passed on the push of `a11977a` to `main`. CI runs `tsc -b` once as `typecheck`, which is the same command as the root `build`, and also builds the web and API production artifacts.
- [x] The browser shows the API as healthy, and shows an error state when the API or database is down. Checked on 2026-12-13 against the fresh clone at http://localhost:5173/: "API is ready / Database is up"; with Postgres stopped, readiness returned 503, liveness 200, and the page showed "API is not ready" with "Try again"; after Postgres restarted, Try again returned to ready; with the API stopped, the page showed "API is not ready".
- [x] No secrets in the repository. `.env` is not tracked (only `.env.example`). The only passwords in tracked files are the local placeholder `workspace` (`.env.example`, CI service container) and a dummy test value. A scan of all history for common key formats (AWS, GitHub tokens, private keys) found nothing, and GitHub secret scanning reports no alerts.

---

## Phase 1 — Registration, login, logout, current user

**Status:** Done. [PR #23](https://github.com/m-bazooka/workspace/pull/23) was merged to `main`.

**Goal:** A visitor can register, log in, stay logged in across reloads, see who they are, and log out. Sessions live on the server ([ADR-0003](adr/0003-server-side-sessions.md)): the browser holds a random token in an `HttpOnly` cookie, and the database stores only its SHA-256 hash.

**Requirements covered:** AUTH-1 (register, password 12–128 characters), AUTH-2 (unique email, case-insensitive), AUTH-3 (login without revealing whether the email exists), AUTH-4 (logout invalidates the session on the server immediately). Endpoints from [ARCHITECTURE.md section 6](ARCHITECTURE.md#mvp-endpoints): `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`.

**Why now:** every later feature needs to know who is calling. Organizations (Phase 2) need `req.user` to choose an owner.

**Out of scope for Phase 1:** organizations and memberships (Phase 2; `/auth/me` returns the user only until then), password reset, profile editing, and change password (Phase 9), full authentication rate limiting beyond the login-only baseline (Phase 10 per [ARCHITECTURE.md section 13](ARCHITECTURE.md#13-development-phases)), "log out everywhere", and the OpenAPI document (ADR-0006). Step 1.13 assigns OpenAPI to Phase 10, when more endpoints exist and hardening is already scheduled.

**Models:** assigned by Alex when this plan is approved. The Phase 0 model table does not cover Phase 1.

### Step 1.1 — Migrate the test database

Objective: Integration tests run against a migrated `workspace_test`, locally and in CI, before the first table exists.

- [x] Add a root script that runs node-pg-migrate `up` against `TEST_DATABASE_URL` (same `apps/api/migrations` directory). The script is `db:migrate:test`.
- [x] CI: run it after the existing `db:migrate` step, before `npm test`
- [x] Add a small test helper that truncates tables between test files ([TESTING_STRATEGY.md section 3](TESTING_STRATEGY.md#3-test-database-approach)). API test files run one at a time, because they share `workspace_test`.
- [x] Verify: the script creates `pgmigrations` in `workspace_test`. Local format, lint, typecheck, and 29 tests passed. CI is checked on the pull request.
- [x] Commit
- [x] ⏸ Review stop. The work is on `main`.

Files: root `package.json` (script), `.github/workflows/ci.yml`, `apps/api/src/test/` (helper), `README.md` (new script)

Concepts: why tests need the same schema as development, test isolation.

### Step 1.2 — Migration: users and sessions

Objective: The first business tables, exactly as designed in [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

- [x] `db:migrate:create -- create-users-and-sessions` (SQL file with up and down)
- [x] `users`: `uuid` primary key (`gen_random_uuid()`), `email`, `display_name` (CHECK 1–100), `password_hash`, `created_at`, `updated_at`; unique index on `lower(email)`
- [x] `sessions`: `uuid` primary key, `user_id` (FK to `users`), `token_hash bytea` unique, `expires_at`, `last_seen_at`, `created_at`; index on `user_id`
- [x] Integration tests: duplicate email in another case is rejected by the database; a session cannot reference a user that does not exist; `display_name` outside 1–100 characters is rejected
- [x] Verify: `db:migrate`, `db:migrate:down`, `db:migrate` again on local Postgres; inspect with `psql`. `users` and `sessions` appeared, disappeared, and appeared again.
- [x] Commit
- [x] ⏸ Review stop. The work is on `main`.

Files: `apps/api/migrations/<timestamp>_create-users-and-sessions.sql`, an integration test under `apps/api/src/`

Concepts: functional unique index, `bytea`, why only a hash of the token is stored, up and down migrations.

### Step 1.3 — Auth contracts

Objective: One set of Zod schemas for the four auth endpoints, shared by API and web.

- [x] `packages/contracts/src/auth.ts`: register and login request schemas (email normalized, display name 1–100, password 12–128), the public user response schema (never a password hash)
- [x] A Problem Details schema with the optional `errors` list (ARCHITECTURE.md section 6), so the web app can read validation errors
- [x] Unit tests for valid and invalid payloads, including the password length limits
- [x] Commit
- [x] ⏸ Review stop. [Pull request 13](https://github.com/m-bazooka/workspace/pull/13) merged to `main`.

Files: `packages/contracts/src/auth.ts`, `packages/contracts/src/problem.ts`, their tests, `packages/contracts/src/index.ts`

Concepts: one schema for validation and types, why response schemas are validated too.

### Step 1.4 — API: `/api/v1` router, validation, and error types

Objective: The plumbing every endpoint uses, without auth logic yet.

- [x] Mount an `/api/v1` router in `app.ts`
- [x] `middleware/validate.ts`: validates body, params, and query with a Zod schema; passes parsed data in `res.locals.validated` or returns 422 Problem Details with `errors`
- [x] Add `ValidationError`, `UnauthorizedError` (401), `ForbiddenError` (403), `ConflictError` (409) to `shared/errors.ts` and serialize them in the error handler
- [x] Tests: parsed input reaches the handler, invalid input returns 422, and existing 404 and 400 behavior is unchanged
- [x] Commit
- [x] ⏸ Review stop. [Pull request 14](https://github.com/m-bazooka/workspace/pull/14) merged to `main`.

Files: `apps/api/src/app.ts`, `apps/api/src/middleware/validate.ts`, `apps/api/src/middleware/error-handler.ts`, `apps/api/src/shared/errors.ts`, tests

Concepts: 400 vs 422, why validation is middleware and not controller code.

### Step 1.5 — Password hashing

Objective: Argon2id hashing behind two functions.

- [x] Install `argon2` as an API runtime dependency
- [x] `modules/auth/password.ts`: `hashPassword`, `verifyPassword`; use Argon2id with the OWASP baseline (19 MiB, 2 iterations, parallelism 1)
- [x] Unit tests: a hash verifies, a wrong password does not, two hashes of one password differ, and password whitespace is preserved
- [x] Verify: production Docker build passes locally, and the compiled helper hashes and verifies inside the Linux image
- [x] Commit
- [x] ⏸ Review stop. [Pull request 15](https://github.com/m-bazooka/workspace/pull/15) merged to `main`.

Files: `apps/api/package.json`, `package-lock.json`, `apps/api/src/modules/auth/password.ts`, its test

Concepts: hashing vs encryption, salt, why Argon2id is memory-hard.

### Step 1.6 — Sessions and the `authenticate` middleware

Objective: Create, look up, refresh, and delete server-side sessions.

- [x] Session token: 32 random bytes, base64url in the cookie, SHA-256 hash in the database
- [x] `modules/auth/session.repository.ts`: create, find a valid session by hash, update `last_seen_at` at most every five minutes, delete
- [x] Expiry: 7 days idle from recorded activity, 30 days absolute, evaluated with the PostgreSQL clock
- [x] Centralize host-only `workspace_session` cookie options: `HttpOnly`, `Secure` outside local development, `SameSite=Lax`, `Path=/`. Read the fixed-format cookie directly from the header and reject malformed or duplicate values. Redact sent and received cookies from HTTP logs.
- [x] `middleware/authenticate.ts`: valid session → public `req.user`; missing, unknown, or expired → 401
- [x] Integration tests: valid, expired (idle and absolute), unknown, and revoked sessions, plus throttled activity updates
- [x] Commit
- [x] ⏸ Review stop. [Pull request 16](https://github.com/m-bazooka/workspace/pull/16) merged to `main`.

Files: `apps/api/src/modules/auth/session.ts`, `session.repository.ts`, `apps/api/src/middleware/authenticate.ts`, `apps/api/src/types/express.d.ts`, `apps/api/src/app.ts`, tests

Concepts: authentication vs authorization, session fixation, idle vs absolute expiry.

### Step 1.7 — CSRF protection

Objective: Cross-site forms cannot trigger unsafe requests with the user's cookie.

- [x] `middleware/csrf.ts`: before body parsing on `/api/v1` writes, require the configured `Origin` and `X-Requested-With: XMLHttpRequest`; otherwise return 403 Problem Details. `GET`, `HEAD`, and `OPTIONS` pass through.
- [x] Validate `APP_ORIGIN` in `env.ts`, default to the Vite origin locally, and require an explicit origin in production. Document it in `.env.example` and `README.md`.
- [x] HTTP tests cover missing and foreign headers, accepted writes, untouched reads, and 400 for malformed JSON on a trusted write. Browser smoke test through Vite confirmed the guard and health check behavior.
- [x] Commit
- [x] ⏸ Review stop. [Pull request 17](https://github.com/m-bazooka/workspace/pull/17) merged to `main`.

Files: `apps/api/src/middleware/csrf.ts`, `apps/api/src/config/env.ts`, `apps/api/src/app.ts`, `apps/api/src/server.ts`, `.env.example`, `README.md`, tests

Concepts: what CSRF is, why `SameSite=Lax` alone is not enough, why a custom header works.

### Step 1.8 — Register

Objective: `POST /api/v1/auth/register` creates a user and logs them in.

- [x] `modules/auth/` routes, controller, service, user repository (four layers, ARCHITECTURE.md section 5). Mount registration behind CSRF and Zod validation.
- [x] Hash the password before opening a transaction. Insert the user and session together with `withTransaction`; after commit, set the cookie and return `201` with the public user and `Cache-Control: no-store`. No `Location`: there is no canonical user read URL for this response.
- [x] Integration tests: cookie flags and persisted hashes, concurrent case-insensitive duplicates → 409 for the loser, missing or invalid fields (including NUL in a display name) → 422, CSRF failures → 403, credentials excluded from the response body and logs, and a session-insert failure rolls back the user.
- [x] Commit
- [x] ⏸ Review stop. [Pull request 18](https://github.com/m-bazooka/workspace/pull/18) merged to `main`.

Files: `apps/api/src/modules/auth/auth.routes.ts`, `auth.controller.ts`, `auth.service.ts`, `user.repository.ts`, `register.test.ts`; `apps/api/src/app.ts`, `apps/api/src/server.ts`; `packages/contracts/src/auth.ts` and `auth.test.ts`

Concepts: why register is a transaction, mapping a unique-violation error to 409.

### Step 1.9 — Login and logout

Objective: `POST /api/v1/auth/login` and `POST /api/v1/auth/logout`.

- [x] Login: verify the password and issue a new token. If the browser presented a session, replace it in one transaction without revoking other sessions. Return `200` with public fields and a session cookie.
- [x] Unknown email and wrong password return the same `401` problem (apart from the per-request ID). Both run one Argon2id verification.
- [x] CodeQL flagged unthrottled login. Apply a login-only limit of 20 attempts per minute per connection IP before validation or hashing; return `429` Problem Details and `Retry-After`. Proxy-aware and per-email limits remain in Phase 10.
- [x] Logout: delete the presented session, clear the cookie, and return `204`. Repeated requests also return `204`.
- [x] PostgreSQL integration tests cover login, identical credential failures, rotation and rollback, logout revocation, retries, validation, and CSRF.
- [x] Commit
- [x] ⏸ Review stop. [Pull request 19](https://github.com/m-bazooka/workspace/pull/19) merged to `main`.

Files: `apps/api/src/modules/auth/*`, tests

Concepts: account enumeration, why logout must be server-side.

### Step 1.10 — Current user

Objective: `GET /api/v1/auth/me` returns the logged-in user.

- [x] Route behind `authenticate`; returns the public user schema, with `Cache-Control: no-store` on successes and errors.
- [x] PostgreSQL integration tests use `/auth/me` for real session checks: `200` with a valid cookie, `401` without and after logout.
- [x] Commit
- [x] ⏸ Review stop. [Pull request 20](https://github.com/m-bazooka/workspace/pull/20) merged to `main`.

Files: `apps/api/src/modules/auth/auth.routes.ts`, `auth.controller.ts`, `login-logout.test.ts`, and `docs/ARCHITECTURE.md`

Concepts: how the frontend learns who is logged in without reading the cookie.

### Step 1.11 — Web: auth API layer

Objective: Typed request functions and hooks for the four endpoints.

- [x] Extend `lib/api-client.ts`: same-origin credentials, JSON `POST`, `X-Requested-With: XMLHttpRequest` on writes, empty `204`, and validated Problem Details on `ApiError`.
- [x] `features/auth/api.ts` and hooks: `useCurrentUser`, `useRegister`, `useLogin`, `useLogout`. Only a `401` from the current-user endpoint means signed out. Successful auth mutations cancel in-flight queries, clear previous-session query data, and update the current-user observers.
- [x] Use a stubbed `fetch` for web tests; keep the API functions and hooks real ([TESTING_STRATEGY.md section 2](TESTING_STRATEGY.md#2-what-we-deliberately-do-not-mock)).
- [x] Test the client and hooks, including cancellation and logout cache behavior.
- [x] Commit
- [x] ⏸ Review stop — merged in [PR #21](https://github.com/m-bazooka/workspace/pull/21).

Files: `apps/web/src/lib/api-client.ts`, `apps/web/src/features/auth/api.ts`, `apps/web/src/features/auth/hooks.ts`, tests

Concepts: query keys and invalidation, why the browser never touches the session token.

### Step 1.12 — Web: register, login, and a protected page

Objective: The screens a user sees.

- [x] Install React Hook Form and the Zod resolver; add the shadcn `Input` and reuse `Card` and `Button`.
- [x] `/register` and `/login` use the shared contract schemas, map 422 field errors, and show one form-level message for login 401 or registration 409.
- [x] `/account` shows the user's name and Log out button. Signed-out users go to `/login`; session-check failures stay on `/account` with a retry.
- [x] Component tests cover validation, submission, server errors, signed-out redirects, session retries, and logout.
- [x] Verified in Edge against the local API and database: registration, reload with session intact, logout, login, wrong password, duplicate email, and keyboard-only registration and logout.
- [x] Commit
- [x] ⏸ Review stop — merged in [PR #22](https://github.com/m-bazooka/workspace/pull/22).

Files: `apps/web/package.json`, `apps/web/src/app/router.tsx`, `apps/web/src/features/auth/*`, `apps/web/src/components/ui/*` (generated), tests

Concepts: client validation as feedback, server validation as the rule; protected routes.

### Step 1.13 — Phase review and documentation sync

Objective: Close Phase 1 with accurate documentation.

- [x] Update `README.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `TESTING_STRATEGY.md` where the implementation differs from the plan. OpenAPI stays unbuilt and is assigned to Phase 10.
- [x] Tick Phase 1 boxes only with evidence (each definition-of-done box below records its evidence)
- [x] End-of-phase report and learning checkpoint (in the Step 1.13 pull request description)
- [x] Plan Phase 2 steps in this file for review
- [x] ⏸ Review stop — merged in [PR #23](https://github.com/m-bazooka/workspace/pull/23).

Files: `README.md`, `docs/*.md`, `docs/DEVELOPMENT_STEPS.md`

Note: the review found documentation drift, not missing Phase 1 behavior. `ARCHITECTURE.md` still described auth as a later plan, claimed `/api/docs` already existed, and listed a single `auth.repository.ts`. `DATABASE_DESIGN.md` still said no business tables existed. `TESTING_STRATEGY.md` named factory helpers that Phase 1 did not add. The development database held an existing local account, so the rollback check ran against `workspace_test` only.

### Phase 1 definition of done

- [x] In the browser: register, reload and stay logged in, log out, log in again; a wrong password and a duplicate email show clear errors. Checked on 2026-12-25 in a fresh Edge context against http://localhost:5173/: signed-out `/account` went to `/login`; register opened `/account` with the display name; reload kept the session; logout returned to `/login`; a wrong password showed "Email or password is incorrect."; the correct password signed in again; a second registration with the same email showed "An account already uses this email." Step 1.12 also covered keyboard-only registration and logout.
- [x] Every Authentication and CSRF scenario in [TESTING_STRATEGY.md section 4](TESTING_STRATEGY.md#4-required-scenarios-per-area) has a passing test; test full proxy-aware and per-email rate limiting in Phase 10. On 2026-12-25, `corepack npm test` passed 141 tests, including register success, duplicate email → 409, weak/missing fields → 422, identical 401s for unknown email and wrong password, logout revocation, idle and absolute expiry → 401, cookie flags, CSRF 403s, and the 21st login attempt → 429.
- [x] No API response contains a password hash or a session token in its body. Register, login, and `/auth/me` parse `publicUserSchema` and return only `id`, `email`, `displayName`, and `createdAt`. Tests compare the JSON body to that public object. The session token is sent only in `Set-Cookie`.
- [x] Migrations apply to an empty database in CI and roll back locally. CI on `02ac1d5` (`main` after [PR #22](https://github.com/m-bazooka/workspace/pull/22)) ran `db:migrate` and `db:migrate:test` from empty databases. Locally on 2026-12-25, `workspace_test` rolled back to only `pgmigrations`, then `db:migrate:test` recreated `users` and `sessions`. The development database was left unchanged.
- [x] `format:check`, `lint`, `typecheck`, `test`, `build`, and the Docker build pass locally and in CI. Locally on 2026-12-25 at `02ac1d5`: all of those passed (141 tests). The web build warned that the main bundle is 526 kB minified. In CI: Quality gates and CodeQL passed on the push of `02ac1d5` to `main`.

---

## Phase 2 — Organizations: create, list, switch, rename; app shell

**Status:** In progress. Step 2.6 on `phase-2/phase-review`. Steps 2.1–2.5 are on `main`.

**Goal:** A signed-in user can create an organization and become its owner, see only the organizations they belong to, switch the active organization in the URL, and rename an organization they own. The app gains a shell with a sidebar and top bar.

**Requirements covered:** ORG-1 (create organization and become owner), ORG-5 (a user only sees organizations they belong to). MVP organization scope also includes list, switch, and rename.

**Why now:** every later tenant-scoped feature needs an organization, a membership, and `require-org-member`.

**Out of scope for Phase 2:** invitations, role changes, and removing members (Phase 3); projects and tasks (Phases 4–5); password reset and profile editing (Phase 9); OpenAPI (Phase 10).

**Models:** assigned when this plan is approved.

### Step 2.1 — Migration: organizations and memberships

Objective: The tenant tables from [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

- [x] `organizations`: `uuid` primary key, `name`, unique `slug`, `created_by`, `created_at`
- [x] `organization_members`: composite primary key `(organization_id, user_id)`, `role` CHECK (`owner|admin|member`), `joined_at`. Deleting an organization cascades to memberships. Deleting a user is restricted while memberships or created organizations remain. Index on `user_id` for "which orgs am I in?"
- [x] Integration tests: a membership cannot reference a missing user or organization; an invalid role is rejected
- [x] Verify: migrate up, down, and up again on `workspace_test`. The new tables appeared, disappeared, and appeared again. 145 tests passed.
- [x] Commit
- [x] ⏸ Review stop — merged in [PR #24](https://github.com/m-bazooka/workspace/pull/24).

Files: `apps/api/migrations/<timestamp>_create-organizations-and-members.sql`, an integration test under `apps/api/src/`

Concepts: composite primary keys, why the organization is the tenant boundary.

### Step 2.2 — Organization contracts

Objective: Shared Zod schemas for create, list, read, and rename.

- [x] Request and response schemas in `packages/contracts`, including the membership role. Create and rename accept a trimmed name. Responses include `id`, `name`, `slug`, and the caller's `role`.
- [x] Add `currentUserSchema`: the public user plus `memberships`. Register and login still use `publicUserSchema`. The API and web app switch `/auth/me` to the new schema in Step 2.3.
- [x] Unit tests for valid and invalid payloads. 159 tests passed.
- [x] Commit
- [x] ⏸ Review stop — merged in [PR #25](https://github.com/m-bazooka/workspace/pull/25).

Files: `packages/contracts/src/organizations.ts`, current-user schema updates, tests, `packages/contracts/src/index.ts`

Concepts: one schema for API validation and web forms.

### Step 2.3 — Create, list, and membership middleware

Objective: A signed-in user can create an organization and list only their own.

- [x] `require-org-member`: `:orgId` plus `req.user` loads the membership or returns `404`
- [x] `POST /api/v1/organizations` inserts the organization and the owner membership in one transaction
- [x] `GET /api/v1/organizations` returns only organizations the caller belongs to
- [x] `GET /api/v1/auth/me` includes memberships
- [x] Integration tests: unauthenticated → 401; create makes the caller owner; another user does not see that organization. 172 tests passed.
- [x] Commit
- [x] ⏸ Review stop — merged in [PR #26](https://github.com/m-bazooka/workspace/pull/26).

Files: `apps/api/src/middleware/require-org-member.ts`, `apps/api/src/modules/organizations/*`, auth current-user response, tests

Concepts: why a missing membership is `404`, create-organization as a transaction.

### Step 2.4 — Read and rename an organization

Objective: Members can read an organization; owners can rename it.

- [x] `GET /api/v1/organizations/:orgId` behind `require-org-member`
- [x] `PATCH /api/v1/organizations/:orgId` for owners; other members → 403
- [x] A user from another organization gets `404`, not `403`
- [x] Integration tests for read, rename, forbidden rename, and cross-tenant `404`. 176 tests passed.
- [x] Commit
- [x] ⏸ Review stop — merged in [PR #27](https://github.com/m-bazooka/workspace/pull/27).

Files: `apps/api/src/modules/organizations/*`, tests

Concepts: authentication vs authorization, tenant isolation tests.

### Step 2.5 — App shell and organization screens

Objective: The signed-in UI can create, list, switch, and rename organizations.

- [x] App shell: sidebar, top bar, organization switcher
- [x] `/orgs/new` and `/orgs/:orgId` using the shared schemas
- [x] Signed-out visitors still go to `/login`
- [x] Component tests for create, switch, rename, and empty/error states. 183 tests passed.
- [x] Verify in the browser: create an organization, reload, switch, rename
- [x] Commit
- [x] ⏸ Review stop — merged in [PR #28](https://github.com/m-bazooka/workspace/pull/28).

Files: `apps/web/src/app/*`, `apps/web/src/features/organizations/*`, router, tests

Concepts: organization ID in the URL, server state in TanStack Query.

### Step 2.6 — Phase review and documentation sync

Objective: Close Phase 2 with accurate documentation.

- [x] Update `README.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `TESTING_STRATEGY.md` where the implementation differs from the plan
- [x] Tick Phase 2 boxes only with evidence
- [x] End-of-phase report and learning checkpoint (in the Step 2.6 pull request description)
- [x] Plan Phase 3 steps in this file for review
- [ ] ⏸ Review stop

Files: `README.md`, `docs/*.md`, `docs/DEVELOPMENT_STEPS.md`

Note: the review found documentation drift, not missing Phase 2 behavior. `README.md` still stopped at Phase 1. `ARCHITECTURE.md` still described the app shell as later work, put the organization switcher in the sidebar, and said the sidebar collapses to a sheet. The built shell puts the switcher in the top bar and stacks on small screens. `DATABASE_DESIGN.md` said every table has `updated_at`; the Phase 2 tables do not. `TESTING_STRATEGY.md` still said named factories could wait until organizations exist; Phase 2 did not add them. A leftover local `packages/contracts/dist` from an earlier contracts compile made `npm run build -w @workspace/web` resolve stale JavaScript. Compiling contracts first fixed that local build. CI starts from a clean checkout without `dist/`.

### Phase 2 definition of done

- [x] In the browser: create an organization, see it after reload, switch to it, rename it as owner. Checked on 2026-12-25 against http://localhost:5173/ with a throwaway account. Created Acme Studio, reloaded, created Northwind Studio, switched back to Acme, and renamed it to “Acme Renamed”; the slug stayed the same. Signed-out `/orgs/new` went to `/login`. A 390×844 viewport showed the stacked shell after the layout fix. The existing local account was logged out of the Cursor browser tab only; no data was destroyed.
- [x] Every tenant-isolation scenario for the Phase 2 endpoints has a passing test: a user of org B requesting org A's organization → 404. `organizations.test.ts` covers list (another user does not see the organization) and GET/PATCH of another organization's id (404, not 403). On 2026-12-25, `corepack npm test` passed 183 tests.
- [x] Creating an organization always creates the owner membership in the same transaction. Step 2.3 inserts both rows in `withTransaction`. The create test reads `organization_members` and asserts the caller is owner. A slug collision retries in a new transaction; the organization and owner membership still commit together.
- [x] `format:check`, `lint`, `typecheck`, `test`, `build`, and the Docker build pass locally and in CI. Locally on 2026-12-25 at `d34c1d6`: format, lint, typecheck, test (183), root `build`, web production build after compiling contracts, and `docker build -f apps/api/Dockerfile` passed. The web build warned that the main bundle is 535 kB minified. In CI: Quality gates, Dependency review, and CodeQL passed on [PR #28](https://github.com/m-bazooka/workspace/pull/28). Merge commit `d34c1d6`.

---

## Phase 3 — Members and invitations; role management

**Status:** Planned. Work starts only after this plan is approved.

**Goal:** An owner or admin can invite an email address with a role, the invited user can preview and accept the invitation, and owners or admins can list members, change roles, and remove members. The organization always keeps at least one owner.

**Requirements covered:** ORG-2 (invite an email with a role; the invitation expires after 7 days), ORG-3 (accepting makes the user a member with the invited role), ORG-4 (change roles and remove members, subject to the last-owner rule).

**Why now:** Phase 2 created the tenant and the owner membership. Later project membership needs more than one person in the organization.

**Out of scope for Phase 3:** projects and tasks (Phases 4–5); password reset and profile editing (Phase 9); OpenAPI (Phase 10); deleting an organization; a member leaving on their own; transferring ownership as a separate action. Granting the owner role stays owner-only, matching the permission matrix. Admins can invite, change roles, and remove members, except they cannot change an owner's role.

**Email:** there is no mailer yet. Create invitation stores a hashed token and returns the accept path so the inviter can share the link. Sending through Mailpit waits until a mailer exists, unless this review asks to add a small local sender now.

**Models:** assigned when this plan is approved.

### Step 3.1 — Migration: invitations

Objective: The invitation table from [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

- [ ] `organization_invitations`: `uuid` primary key, `organization_id`, `email`, `role` CHECK (`admin|member`), unique `token_hash`, `invited_by`, `expires_at`, `accepted_at`, `revoked_at`
- [ ] Partial unique index: one open invitation per email per organization (`accepted_at` and `revoked_at` are null)
- [ ] Integration tests: an invitation cannot reference a missing organization or user; a second open invitation for the same email is rejected; an owner role is rejected
- [ ] Verify: migrate up, down, and up again on `workspace_test`
- [ ] Commit
- [ ] ⏸ Review stop

Files: `apps/api/migrations/<timestamp>_create-organization-invitations.sql`, an integration test under `apps/api/src/`

Concepts: hashing the invitation token, why a partial unique index allows a later re-invite.

### Step 3.2 — Invitation and member contracts

Objective: Shared Zod schemas for invitations and member changes.

- [ ] Request and response schemas for create invitation, list invitations, preview, accept, list members, and change role
- [ ] Invite role is `admin` or `member`. Member role changes follow the permission matrix.
- [ ] Unit tests for valid and invalid payloads
- [ ] Commit
- [ ] ⏸ Review stop

Files: `packages/contracts/src/` invitation and member schemas, tests, `packages/contracts/src/index.ts`

Concepts: one schema for API validation and web forms.

### Step 3.3 — Create, list, and revoke invitations

Objective: An owner or admin can invite, list open invitations, and revoke one.

- [ ] `GET` and `POST /api/v1/organizations/:orgId/invitations` for owner or admin; a member gets `403`; a user outside the organization gets `404`
- [ ] Store only the token hash. The create response includes the accept path. Expiry is 7 days.
- [ ] `DELETE /api/v1/organizations/:orgId/invitations/:invitationId` revokes an open invitation
- [ ] Integration tests: unauthenticated → 401; member → 403; outsider → 404; duplicate open invite → 409
- [ ] Commit
- [ ] ⏸ Review stop

Files: `apps/api/src/modules/` invitation routes, controller, service, repository, tests

Concepts: why the raw token is shown once, authorization vs tenant isolation.

### Step 3.4 — Preview and accept an invitation

Objective: An invited user can see the organization name and role, then accept.

- [ ] `GET /api/v1/invitations/:token` is public and returns the organization name and invited role, or `404` when the token is missing, expired, revoked, or already accepted
- [ ] `POST /api/v1/invitations/:token/accept` requires a session. The signed-in email must match the invitation. Accept locks the invitation row, inserts the membership, and marks the invitation accepted in one transaction.
- [ ] Integration tests: accept success; wrong email → 403; expired or revoked → 404; two simultaneous accepts create exactly one membership
- [ ] Commit
- [ ] ⏸ Review stop

Files: invitation preview and accept handlers, tests

Concepts: `SELECT ... FOR UPDATE`, why accept is a transaction.

### Step 3.5 — List members, change roles, and remove members

Objective: Members can see who belongs to the organization. Owners and admins can change roles and remove members without removing the last owner.

- [ ] `GET /api/v1/organizations/:orgId/members` for any member
- [ ] `PATCH` and `DELETE /api/v1/organizations/:orgId/members/:userId` for owner or admin, following the permission matrix
- [ ] Last-owner rule: lock the organization's owner rows and refuse if this is the last owner
- [ ] Integration tests: member cannot change roles; admin cannot change an owner; last owner cannot be demoted or removed; outsider → 404
- [ ] Commit
- [ ] ⏸ Review stop

Files: member routes, controller, service, repository, tests

Concepts: row locks for the last-owner rule, permission matrix vs membership.

### Step 3.6 — Members screens and accept invitation

Objective: The signed-in UI can invite, share the accept link, manage members, and accept an invitation.

- [ ] `/orgs/:orgId/members` behind the app shell: member list, invite form for owner or admin, role change, remove, revoke invitation
- [ ] `/invitations/:token` preview and accept. A signed-out visitor is sent to `/login` and can return to the invitation.
- [ ] Component tests for invite, accept, forbidden actions, last-owner error, and empty/error states
- [ ] Verify in the browser: invite, accept as a second user, change a role, remove a member
- [ ] Commit
- [ ] ⏸ Review stop

Files: `apps/web/src/features/organizations/members/*`, invitation page, router, tests

Concepts: invitation token in the URL, permission-dependent UI.

### Step 3.7 — Phase review and documentation sync

Objective: Close Phase 3 with accurate documentation.

- [ ] Update `README.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `TESTING_STRATEGY.md` where the implementation differs from the plan
- [ ] Tick Phase 3 boxes only with evidence
- [ ] End-of-phase report and learning checkpoint
- [ ] Plan Phase 4 steps in this file for review
- [ ] ⏸ Review stop

Files: `README.md`, `docs/*.md`, `docs/DEVELOPMENT_STEPS.md`

### Phase 3 definition of done

- [ ] In the browser: invite a second user, accept, see both members, change a role, remove a member
- [ ] Every tenant-isolation scenario for the Phase 3 endpoints has a passing test
- [ ] Accepting an invitation inserts the membership and marks the invitation accepted in the same transaction
- [ ] The last owner cannot be demoted or removed
- [ ] `format:check`, `lint`, `typecheck`, `test`, `build`, and the Docker build pass locally and in CI

⏸ **Review:** work on Phase 3 starts only after this plan is approved.

---

## Phases 4–12

Planned here before each phase starts, following the same format.
