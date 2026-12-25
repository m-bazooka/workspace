# WorkSpace

A multi-tenant project management SaaS: organizations, members, projects, tasks, comments, activity, and a dashboard. Built as a production-oriented, educational full-stack project with React, Express, PostgreSQL, and AWS.

## Status

Phase 0 (foundation) is built: npm workspaces, strict TypeScript, ESLint and Prettier, Vitest, PostgreSQL and Mailpit in Docker Compose, an Express API with health checks, a web status page, an API Docker image, and CI on every pull request. Phase 1 is built: register, log in, stay logged in across reloads, see the current user, and log out. Sessions live on the server; the browser holds an `HttpOnly` cookie. Phase 2 is built: a signed-in user can create an organization and become its owner, see only the organizations they belong to, switch the active organization in the URL, and rename an organization they own. See [Development steps](docs/DEVELOPMENT_STEPS.md) and [Development phases](docs/ARCHITECTURE.md#13-development-phases).

## Documentation

| Document | Contents |
|----------|----------|
| [Project requirements](docs/PROJECT_REQUIREMENTS.md) | Product, users, MVP scope, roles and permissions, functional and non-functional requirements, journeys, screens |
| [Architecture](docs/ARCHITECTURE.md) | Stack, repository layout, frontend and backend layers, API design, security, CI/CD, AWS, environments, phases, risks |
| [Database design](docs/DATABASE_DESIGN.md) | ER diagram, constraints, indexes, tenant isolation, transactions, migrations, seed data |
| [Testing strategy](docs/TESTING_STRATEGY.md) | Test types, tools, required scenarios, where tests run |
| [Development steps](docs/DEVELOPMENT_STEPS.md) | Step-by-step checklists per phase, with progress |
| [Architecture Decision Records](docs/adr/) | Why key decisions were made |

### Decisions

- [ADR-0001](docs/adr/0001-modular-monolith-npm-workspaces.md) Modular monolith in an npm workspaces monorepo
- [ADR-0002](docs/adr/0002-raw-sql-pg-node-pg-migrate.md) Parameterized SQL with node-postgres and node-pg-migrate
- [ADR-0003](docs/adr/0003-server-side-sessions.md) Server-side sessions with HttpOnly cookies
- [ADR-0004](docs/adr/0004-tenant-isolation.md) Shared-schema multi-tenancy, organization as tenant
- [ADR-0005](docs/adr/0005-ui-shadcn-tailwind.md) shadcn/ui with Tailwind CSS
- [ADR-0006](docs/adr/0006-api-conventions.md) REST conventions, shared Zod contracts, generated OpenAPI

## Getting started

### Prerequisites

- **Node.js 24** (the version in `.nvmrc`). Node 24 ships with Corepack.
- **npm 11.21.3 through Corepack.** `package.json` pins npm in its `packageManager` field. Run every npm command in this repository as `corepack npm ...`, which uses the pinned version. You do not need to upgrade the npm on your PATH. The first `corepack npm` command may ask to download npm 11.21.3; answer yes.
- **Docker Desktop** (runs PostgreSQL 17 and Mailpit).
- **Git.**

### First run

From the repository root:

```bash
corepack npm ci                 # install exactly what package-lock.json lists
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
corepack npm run db:up          # start PostgreSQL 17 and Mailpit in Docker
corepack npm run db:migrate     # apply migrations to the development database
corepack npm run db:migrate:test # apply the same migrations to workspace_test
```

`.env` is git-ignored. The passwords in `.env.example` are placeholders for the local Docker containers, not staging or production secrets.

PostgreSQL is published on host port **5433**, because 5432 is often taken by another local Postgres. Inside the Compose network it still listens on 5432. `db:up` also creates a second database, `workspace_test`, which the tests use. That only happens the first time the data volume is created.

Then start the API and the web app, each in its own terminal:

```bash
corepack npm run dev -w @workspace/api   # Express API on http://127.0.0.1:3001 (tsx watch)
corepack npm run dev -w @workspace/web   # Vite dev server on http://localhost:5173
```

Open http://localhost:5173/. On Windows, Vite may listen only on `localhost` (IPv6 `::1`), so `http://127.0.0.1:5173/` can fail to connect. The status page calls `/health/ready` on the Vite origin. Register at `/register`, log in at `/login`, and open `/account` after signing in. From there, create an organization at `/orgs/new`. The organization page is `/orgs/:orgId`. The organization switcher is in the top bar. Vite proxies `/health` and `/api` to the API at `http://127.0.0.1:3001`, so the browser only talks to one origin and the API has no CORS middleware.

For writes to `/api/v1`, the API checks that the browser's `Origin` matches `APP_ORIGIN` and that the request includes `X-Requested-With: XMLHttpRequest`. `APP_ORIGIN` defaults to `http://localhost:5173` in development. If you open Vite on a different host or port, set `APP_ORIGIN` in `.env` to that browser origin and restart the API.

| Service | Address |
|---------|---------|
| Web app (Vite) | http://localhost:5173/ |
| API liveness / readiness | http://127.0.0.1:3001/health/live, http://127.0.0.1:3001/health/ready |
| PostgreSQL | `localhost:5433` (user, password, and database from `.env`) |
| Mailpit inbox | http://localhost:8025 |
| Mailpit SMTP | `localhost:1025` |

### Database scripts

| Command | What it does |
|---------|--------------|
| `corepack npm run db:up` | Start PostgreSQL and Mailpit |
| `corepack npm run db:down` | Stop and remove the containers. The data volume is kept. |
| `corepack npm run db:psql` | Open `psql` inside the Postgres container |
| `corepack npm run db:migrate` | Apply pending migrations from `apps/api/migrations` to the development database |
| `corepack npm run db:migrate:test` | Apply the same migrations to `workspace_test` |
| `corepack npm run db:migrate:down` | Roll back the last migration on the development database |
| `corepack npm run db:migrate:create -- <name>` | Create a new SQL migration file |

The migrate scripts read `.env` with `node --env-file=.env`. Do not run `docker compose down -v`: `-v` deletes the database volume and all local data.

### Quality checks

The same checks run in CI on every pull request. From the repository root:

```bash
corepack npm run format:check   # Prettier
corepack npm run lint           # ESLint
corepack npm run typecheck      # tsc -b, all projects
corepack npm test               # Vitest: unit, component, and integration tests
corepack npm run build          # tsc -b (type declarations only, no JavaScript)
```

`corepack npm test` needs `.env`, the Docker PostgreSQL running, and `corepack npm run db:migrate:test`, because the integration tests connect to `workspace_test` through `TEST_DATABASE_URL`.

### Production builds

```bash
corepack npm run build -w @workspace/web            # web bundle in apps/web/dist/client
npx tsc -p packages/contracts/tsconfig.build.json   # contracts JavaScript in packages/contracts/dist
npx tsc -p apps/api/tsconfig.build.json             # API JavaScript in apps/api/dist
docker build -f apps/api/Dockerfile -t workspace-api:0.0.0 .   # API image, from the repository root
```

The root `build` script only emits type declarations. Runnable JavaScript comes from each package's `tsconfig.build.json`. The built API imports `@workspace/contracts` from its `dist/index.js` only when Node starts with `--conditions=production` (the API's `start` script and the Docker image both do this).

When running the API in production mode, set `APP_ORIGIN` to the public browser origin (for example, `https://app.example.com`), not the internal API or container address.

### Continuous integration

Pull requests to `main` must pass three checks: **Quality gates** (`.github/workflows/ci.yml`), **Dependency review**, and **Analyze JavaScript and TypeScript** (CodeQL). The branch must also be up to date with `main`. Dependabot opens weekly update pull requests for npm, GitHub Actions, and the API's Docker base image.
