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

**Status:** In progress. Step 0.10 at the review stop (Sonnet 5.5). Pull request 7 is open and `main` is protected.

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
- [ ] ⏸ Review stop

Files: `.github/workflows/ci.yml`, `.github/workflows/dependency-review.yml`, `.github/workflows/codeql.yml`, `.github/dependabot.yml`

Note: the repo has one `npm test` (`vitest run`), so the workflow runs unit, component, and integration tests in that single step; there is no separate integration script. CI creates `workspace_test` itself with `psql`, because a GitHub Actions service container does not run `docker/postgres/init.sql`. It also writes a runner-only `.env` so `npm run db:migrate` (which uses `node --env-file=.env`) migrates the empty database before the tests. Dependency review is its own pull-request-only workflow and cannot run on the first push of `main`. Dependabot's `docker` ecosystem covers `apps/api/Dockerfile`; `docker-compose.yml` is not covered, so its image versions (`postgres:17`, Mailpit) are updated by hand. The public repository is `m-bazooka/workspace`. The first push of `main` passed Quality gates and CodeQL. Dependency review also needs the repository dependency graph, which is now enabled. Dependabot pull requests opened before that returned 403 from the dependency review API.

Concepts: CI vs CD, quality gates, service containers, why CI uses `npm ci`, branch protection.

### Step 0.11 — Phase review and documentation sync

**Model:** Opus 5.5

Objective: Close the phase with accurate documentation and a shared understanding.

- [ ] Update `README.md` "Getting started" with the real commands, now that they work
- [ ] Update `ARCHITECTURE.md` and `DATABASE_DESIGN.md` wherever implementation differed from the plan
- [ ] Tick all Phase 0 boxes here; mark Phase 0 done
- [ ] End-of-phase report and learning checkpoint
- [ ] Plan Phase 1 steps in this file for review
- [ ] ⏸ Review stop

Files: `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`, `docs/DEVELOPMENT_STEPS.md`

### Phase 0 definition of done

**Review model:** Opus 5.5. Checked only after steps 0.1–0.11 are complete.

- [ ] On a fresh clone: `npm ci`, `npm run db:up`, `npm run db:migrate`, `npm run dev` start everything
- [ ] `npm run format:check`, `lint`, `typecheck`, `test`, `build` all pass locally and in CI
- [ ] The browser shows the API as healthy, and shows an error state when the API or database is down
- [ ] No secrets in the repository

---

## Phases 1–12

Planned here before each phase starts, following the same format.
