# WorkSpace — Architecture

Status: Draft v1 (kickoff). Checked against the Phase 0 implementation in Step 0.11, the Phase 1 implementation in Step 1.13, and the Phase 2 implementation in Step 2.6. Sections 3–7, 9, and 11 describe what was built where it differs from the plan. Later-phase sections are still the plan. Decisions with lasting impact are recorded in [`adr/`](adr/).

## 1. Architecture style

A **modular monolith**: one backend deployable, one frontend deployable, one PostgreSQL database. Inside the backend, code is split into feature modules (auth, organizations, projects, tasks, ...) with clear boundaries. See [ADR-0001](adr/0001-modular-monolith-npm-workspaces.md).

Why not microservices: one team, one database, strongly related data (tasks reference projects reference organizations). Microservices would add network calls, distributed transactions, and deployment overhead with no benefit at this scale. Good module boundaries keep the option to extract a service later.

```mermaid
flowchart LR
  Browser["Browser<br/>React SPA"] -->|"HTTPS /"| Web["Static files<br/>(Vite build)"]
  Browser -->|"HTTPS /api/v1/*<br/>session cookie"| API["Express API<br/>(Node.js)"]
  API -->|"parameterized SQL<br/>(pg pool)"| DB[("PostgreSQL")]
  API -->|"SMTP / SES"| Mail["Email"]
```

## 2. Technology stack

| Concern | Choice | Why |
|---------|--------|-----|
| Runtime | Node.js 24 LTS | Current LTS; same language front and back |
| Language | TypeScript, `strict: true` | Catch errors at compile time; types are documentation |
| Frontend build | Vite | Fast dev server, standard for React SPAs. Alternative Next.js adds server rendering we do not need behind a login. |
| UI | React, React Router, TanStack Query, React Hook Form, Zod | Mandated stack |
| Components | shadcn/ui + Tailwind CSS (Radix primitives) | See [ADR-0005](adr/0005-ui-shadcn-tailwind.md) |
| Data tables | TanStack Table (headless) | Sorting, pagination, column visibility without imposing styling; pairs with shadcn's data-table pattern |
| Backend | Express 5 | Mandated. Express 5 forwards rejected promises from async handlers to the error handler. |
| Validation | Zod (shared contracts) | One schema used for runtime validation, TypeScript types, and OpenAPI |
| API docs | OpenAPI 3.1 generated from Zod (`@asteasolutions/zod-to-openapi`), served by `swagger-ui-express` in non-production. Not built yet; assigned to Phase 10. | Docs cannot drift from validation because they come from the same schemas |
| Database | PostgreSQL 17 (or newer supported by RDS at setup time) | Mandated |
| DB access | `pg` with hand-written parameterized SQL | See [ADR-0002](adr/0002-raw-sql-pg-node-pg-migrate.md) |
| Migrations | node-pg-migrate | Mandated; versioned, reviewable SQL migrations |
| Password hashing | Argon2id (`argon2` package) | Current OWASP recommendation; memory-hard |
| Logging | pino + pino-http | Fast structured JSON logs; CloudWatch-friendly |
| Security middleware | helmet, express-rate-limit | Secure headers; brute-force protection |
| Local email | Mailpit (Docker) | Catch password-reset and invite emails locally without a real mail service |
| Testing | Vitest, Supertest, React Testing Library, Playwright | See [TESTING_STRATEGY.md](TESTING_STRATEGY.md) |
| Quality | ESLint (flat config, typescript-eslint), Prettier | Enforced in CI |
| Infrastructure | Docker, Docker Compose, Terraform, AWS | Mandated |

Additions beyond the mandated stack are TanStack Table, zod-to-openapi, pino, helmet, express-rate-limit, argon2, and Mailpit. Each is small, solves a specific problem above, and has no simpler equivalent we would otherwise write ourselves. Versions are pinned through the lockfile at install time.

## 3. Repository structure

A monorepo with **npm workspaces**. See [ADR-0001](adr/0001-modular-monolith-npm-workspaces.md).

```
workspace/
├─ apps/
│  ├─ web/                  React SPA (Vite)
│  └─ api/                  Express API
├─ packages/
│  └─ contracts/            Shared Zod schemas + inferred TS types (no runtime dependencies besides zod)
├─ infra/
│  └─ terraform/            AWS infrastructure (added in Phase 11)
├─ docs/                    Requirements, architecture, database, testing, ADRs
├─ docker/postgres/init.sql Creates the workspace_test database when the local volume is first created
├─ .github/
│  ├─ workflows/            ci.yml, dependency-review.yml, codeql.yml (CD added in Phase 11)
│  └─ dependabot.yml        Weekly updates: npm, GitHub Actions, API Docker base image
├─ docker-compose.yml       Local PostgreSQL + Mailpit
├─ .env.example             Documented configuration, no real secrets
└─ package.json             Workspace root: shared scripts and dev tooling
```

Builds (as implemented in Phase 0):

- `tsc -b` (the root `typecheck` and `build` scripts) type-checks every project through project references and emits **declarations only**. It never produces runnable JavaScript.
- Runnable API JavaScript comes from `packages/contracts/tsconfig.build.json` and `apps/api/tsconfig.build.json`, run in that order. The Docker image and CI both do this.
- `@workspace/contracts` exports TypeScript source by default, so `tsx`, Vite, and Vitest read `src/index.ts` directly. Under the `production` export condition it resolves to `dist/index.js`. Node uses that only when started with `--conditions=production`, as the API's `start` script and the Docker image do.
- The web bundle is built by `npm run build -w @workspace/web` into `apps/web/dist/client`, apart from the declaration output in `apps/web/dist`.

Why a monorepo: frontend and backend share API contracts. A change to a request schema, its validation, the backend, the frontend, and the tests can land in one pull request and one CI run. With separate repos we would need to publish and version a contracts package.

What `packages/contracts` contains: request/response Zod schemas, enums (task status, priority, roles), and error shapes. What it must **not** contain: database code, Express code, React code, or business rules. The backend still validates every request itself; sharing schemas means the frontend gives early feedback with the same rules, not that the backend trusts the frontend.

## 4. Frontend architecture

```
apps/web/src/
├─ app/                     Router, providers (QueryClient), RequireSession, AppShell; error boundary comes later
├─ components/
│  ├─ ui/                   shadcn/ui components (owned source code, generated by the shadcn CLI)
│  └─ ...                   App-wide composed components (PageHeader, EmptyState, ...)
├─ features/
│  ├─ auth/                 pages, forms, api.ts, hooks (useCurrentUser, useLogin)
│  ├─ organizations/        api.ts, hooks, CreateOrganizationPage, OrganizationPage
│  ├─ members/
│  ├─ projects/
│  ├─ tasks/
│  └─ dashboard/
├─ lib/
│  ├─ api-client.ts         fetch wrapper: base URL, credentials, JSON, error → ApiError
│  └─ query-client.ts       TanStack Query defaults
└─ main.tsx
```

Responsibilities:

- **Routes/pages** compose a screen and read route params. They do not call `fetch` directly.
- **Feature `api.ts`** holds typed request functions using `api-client` and contract types.
- **Feature hooks** wrap TanStack Query (`useQuery`, `useMutation`) with query keys and cache invalidation.
- **Components** render props and call hooks; forms use React Hook Form with the Zod resolver and the shared schema.
- **Server state** (anything from the API) lives in TanStack Query. **Client state** (open dialogs, filters) lives in component state or the URL. No global state library is needed: TanStack Query removes most of the reason for one.
- Filters, sorting, and pagination are stored in **URL search params**, so lists are shareable and survive refresh.
- Every data view handles four states: loading (skeleton), empty, error (with retry), and success.

Built in Phase 1: `/` (API status), `/register`, `/login`, and `/account`. `/account` is a protected page: a signed-out visitor is sent to `/login`. A failed session check stays on `/account` with a retry, because only a `401` from `GET /api/v1/auth/me` means signed out.

Built in Phase 2: `/orgs/new` and `/orgs/:orgId` sit behind the same session check and an app shell with a sidebar, top bar, and organization switcher. The active organization is the `:orgId` in the URL. `/account` stays outside the shell and links to `/orgs/new`. Login and register still open `/account`. After create, the app opens `/orgs/:id`. The owner sees a rename form; other members see that only an owner can rename. A missing organization shows “Organization not found.”

Later routes (organization in the URL so links are shareable and the active tenant is explicit):

```
/forgot-password  /reset-password  /invitations/:token
/orgs/new
/orgs/:orgId                      → dashboard
/orgs/:orgId/my-tasks
/orgs/:orgId/projects
/orgs/:orgId/projects/:projectId  (task detail opens as a drawer: ?task=:taskId)
/orgs/:orgId/members
/orgs/:orgId/settings
/settings/profile
```

### Design direction

The attached dashboard is used for **hierarchy and composition**, not copied pixel for pixel:

- Left sidebar: organization switcher, primary navigation, user menu at the bottom. Collapses to a sheet on mobile.
- Top bar: breadcrumbs, search, help, notifications (post-MVP), avatar.
- Dashboard: greeting, 4 KPI cards, "My tasks" with Today/Upcoming/Completed tabs, project progress, recent activity.
- Neutral light theme, one blue accent, priority shown with **text + color** (never color alone), generous spacing, 8 px grid.
- Dark mode is cheap with shadcn CSS variables; planned but not MVP-critical.
- Accessibility: Radix primitives give keyboard and screen-reader behavior; we keep visible focus rings, labels, and AA contrast.

Deliberate differences from the screenshot: Inbox/Calendar/Reports and KPI sparklines are post-MVP; KPI trend percentages need historical data we will not have at launch.

Built in Phase 2, the shell is simpler than that direction. The sidebar holds the product name, Create organization, and Account. The organization switcher, display name, and Log out sit in the top bar. Below the `md` breakpoint the shell stacks: the sidebar is full width above the content. A sheet, breadcrumbs, search, and the later navigation items are still the plan.

## 5. Backend architecture

```
apps/api/src/
├─ server.ts                Starts HTTP server, handles shutdown signals
├─ app.ts                   Builds the Express app (used by server.ts and by tests); registers pino-http
├─ config/env.ts            Reads and validates environment variables with Zod; fails fast
├─ db/
│  ├─ pool.ts               pg Pool
│  └─ transaction.ts        withTransaction(fn): BEGIN / COMMIT / ROLLBACK
├─ health/health.routes.ts  Readiness handler (SELECT 1); liveness is inline in app.ts
├─ middleware/
│  ├─ request-id.ts
│  ├─ authenticate.ts       session cookie → req.user (or 401)
│  ├─ require-org-member.ts :orgId + req.user → req.membership (or 404)
│  ├─ validate.ts           Zod validation of params, query, body
│  ├─ csrf.ts               Origin check + custom header on unsafe methods
│  └─ error-handler.ts      Converts errors to Problem Details responses
├─ modules/
│  ├─ auth/                 auth.routes.ts, auth.controller.ts, auth.service.ts, user.repository.ts, session.repository.ts, session.ts, password.ts
│  ├─ organizations/        organizations.routes.ts, organizations.controller.ts, organizations.service.ts, organizations.repository.ts, slug.ts
│  ├─ members/
│  ├─ projects/
│  ├─ tasks/
│  ├─ comments/
│  ├─ activity/
│  └─ dashboard/
├─ shared/errors.ts         AppError subclasses: NotFound, Forbidden, Conflict, ValidationError
└─ openapi.ts               Registers contract schemas and routes into the OpenAPI document
```

Built in Phase 0: `server.ts`, `app.ts`, `config/env.ts`, `db/`, `health/`, `middleware/request-id.ts`, `middleware/error-handler.ts`, and `shared/errors.ts` (`AppError`, `NotFoundError`, `InvalidJsonError`). Built in Phase 1: `middleware/authenticate.ts`, `middleware/validate.ts`, `middleware/csrf.ts`, the auth module files listed above, helmet, and a login-only rate limit. Built in Phase 2: `middleware/require-org-member.ts` and the organizations module files listed above. Create generates a unique slug from the name. A slug collision retries in a new transaction, because a unique violation aborts the current PostgreSQL transaction. The organization and the owner membership still commit together. Rename updates the name and keeps the slug. The other feature modules and `openapi.ts` are still the plan. Two places differ from the original plan. Migrations live in `apps/api/migrations/`, outside `src/`, so they are not compiled and the Docker image copies them as they are. There is no `http-logger.ts`: `app.ts` registers `pino-http` directly, with the request ID and redaction of the `authorization` and `cookie` headers, including `set-cookie`. The auth module uses `user.repository.ts` and `session.repository.ts` instead of a single `auth.repository.ts`.

Layer responsibilities and the rule each layer follows:

| Layer | Responsibility | Must not |
|-------|----------------|----------|
| Routes | Map method + path to middleware chain and controller | Contain logic |
| Middleware | Cross-cutting concerns: identity, tenant membership, validation, logging, errors | Know feature business rules |
| Controller | Translate HTTP ↔ service call: read validated input, call service, choose status code | Run SQL, make permission decisions |
| Service | Business rules, permission checks, transactions, activity events | Know about `req`/`res` |
| Repository | Parameterized SQL, map rows to typed objects; always scoped by `organization_id` | Make business decisions |

Why four layers: services become testable without HTTP, repositories are the only place SQL lives (easy to review for injection and tenant scoping), and controllers stay thin. Small modules may have very short controllers; we still keep the files so every module looks the same.

Transactions: a service calls `withTransaction(async (client) => ...)` and passes `client` to repository functions. Repository functions accept a `Queryable` (pool or client), so the same function works inside and outside a transaction.

## 6. API design

Conventions are recorded in [ADR-0006](adr/0006-api-conventions.md). Summary:

- Base path `/api/v1`. Breaking changes require `/api/v2`; additive changes do not.
- Tenant-scoped resources live under `/api/v1/organizations/:orgId/...`.
- JSON bodies, `camelCase` fields in JSON, `snake_case` columns in SQL. Repositories do the mapping.
- Timestamps in ISO 8601 UTC; due dates as `YYYY-MM-DD` dates.
- Errors use RFC 9457 Problem Details (`application/problem+json`):

```json
{
  "type": "https://workspace.dev/problems/validation-error",
  "title": "Validation failed",
  "status": 422,
  "detail": "The request body is invalid.",
  "errors": [{ "path": "body.title", "message": "Required" }],
  "requestId": "01J..."
}
```

Validation paths start with `body`, `params`, or `query` to identify the source of the invalid field.

Status codes: `200` OK, `201` Created (with `Location` when the resource has a canonical read URL), `204` No Content, `400` malformed JSON, `401` not authenticated, `403` authenticated but not allowed, `404` not found **or not in your organization**, `409` conflict (duplicate, stale version), `422` validation failed, `429` rate limited, `500` unexpected.

Why `404` instead of `403` for other tenants' resources: `403` confirms the resource exists, which leaks information across tenants.

Pagination:

- Task and project lists: `?page=1&pageSize=25` (max 100), response `{ data, page, pageSize, total }`. Offset pagination supports page numbers and arbitrary sort columns, which a task table needs, and is fast enough at our scale.
- Activity feeds: cursor (keyset) pagination `?cursor=...&limit=20`, response `{ data, nextCursor }`. Feeds grow without bound and are always read newest-first, which is exactly where keyset pagination wins.

Filtering and sorting: `?status=todo,in_progress&priority=high&assigneeId=me&dueBefore=2026-12-31&q=login&sort=-dueDate`. Sort fields are an allowlist mapped to SQL columns (never interpolate user input into `ORDER BY`).

Concurrency: tasks and projects carry a `version` integer. `PATCH` requires the `version` the client last saw; the update runs `... WHERE id = $1 AND version = $2`, and zero updated rows returns `409 Conflict` (optimistic concurrency control).

### MVP endpoints

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | /auth/register | public | creates user + session; `201` with the public user and no `Location` header, because this response has no canonical user read URL |
| POST | /auth/login | public | returns the public user and issues a fresh session; `429` after 20 attempts per minute per IP |
| POST | /auth/logout | session cookie if present | revokes the presented session and clears the cookie; repeat requests return `204` |
| GET | /auth/me | session | current user plus memberships. Register and login still return the public user only. Responses use `Cache-Control: no-store`. |
| POST | /auth/password-reset/request | public | always 202 |
| POST | /auth/password-reset/confirm | public | token + new password |
| PATCH | /users/me | session | profile |
| POST | /users/me/password | session | change password |
| GET / POST | /organizations | session | list mine / create. Create generates a unique slug from the name, inserts the organization and owner membership in one transaction, and returns `201` with `Location: /api/v1/organizations/:orgId`. |
| GET / PATCH / DELETE | /organizations/:orgId | member / owner | GET is available to any member. PATCH rename is owner-only; other members get `403`. A user outside the organization gets `404`. Rename updates the name and keeps the slug. DELETE is later. |
| GET | /organizations/:orgId/members | member | |
| PATCH / DELETE | /organizations/:orgId/members/:userId | admin | last-owner rule |
| GET / POST | /organizations/:orgId/invitations | admin | |
| DELETE | /organizations/:orgId/invitations/:invitationId | admin | revoke |
| GET | /invitations/:token | public | preview (org name, role) |
| POST | /invitations/:token/accept | session | |
| GET / POST | /organizations/:orgId/projects | member | list (visible to me) / create |
| GET / PATCH / DELETE | /organizations/:orgId/projects/:projectId | project member / manager / admin | |
| POST | /organizations/:orgId/projects/:projectId/archive, /unarchive | manager | |
| GET / POST | /organizations/:orgId/projects/:projectId/members | project member / manager | |
| DELETE | /organizations/:orgId/projects/:projectId/members/:userId | manager | |
| GET / POST | /organizations/:orgId/projects/:projectId/tasks | project member | filter, sort, paginate |
| GET | /organizations/:orgId/tasks | member | cross-project, e.g. `assigneeId=me` |
| GET / PATCH / DELETE | /organizations/:orgId/tasks/:taskId | project member | `PATCH` needs `version` |
| GET / POST | /organizations/:orgId/tasks/:taskId/subtasks | project member | |
| GET / POST | /organizations/:orgId/tasks/:taskId/comments | project member | |
| PATCH / DELETE | /organizations/:orgId/comments/:commentId | author / admin | |
| GET | /organizations/:orgId/activity | member | cursor pagination; filtered to visible projects |
| GET | /organizations/:orgId/tasks/:taskId/activity | project member | |
| GET | /organizations/:orgId/dashboard | member | KPI aggregates |
| GET | /health/live, /health/ready | public | outside `/api/v1` |

The generated OpenAPI document (`/api/docs` in non-production) will be the detailed, always-current specification. It is not served yet; Phase 10 adds it.

Health endpoints do not use Problem Details. `GET /health/live` returns `200 { status: "ok" }` without touching the database. `GET /health/ready` runs `SELECT 1` and returns `200` with `{ status: "ok", version, checks: { database: "up" } }`. When the database is unreachable it returns `503` with the same JSON schema (`status: "error"`, `checks.database: "down"`), so load balancers and the status page read one shape.

## 7. Authentication and security

### Authentication vs authorization

- **Authentication** answers "who are you?" (session cookie → user).
- **Authorization** answers "what may you do here?" (is this user a member of this organization, with which role, and are they on this project?).

### Sessions instead of JWT

See [ADR-0003](adr/0003-server-side-sessions.md). On login we generate 32 random bytes, send them to the browser in a cookie, and store only their SHA-256 hash in a `sessions` table. Each request hashes the cookie value and looks the session up.

Cookie name: `workspace_session`. Flags: `HttpOnly` (JavaScript cannot read it, which limits XSS token theft), `Secure` outside local development, `SameSite=Lax`, `Path=/`, host-only. Sessions expire after 7 days idle or 30 days absolute. Login replaces a session presented by the browser without signing out other devices. Auth JSON responses use `Cache-Control: no-store`. The session token appears only in `Set-Cookie`; response bodies contain the public user.

Why not JWT: our API and frontend are same-origin with one backend, so the main JWT benefit (stateless verification across services) does not apply. JWTs cannot be revoked before they expire without a denylist (which is a session table again). Logout, "log out everywhere", and removing a member must take effect immediately.

### Tenant isolation (defense in depth)

See [ADR-0004](adr/0004-tenant-isolation.md).

1. **URL**: tenant-scoped routes include `:orgId`.
2. **Middleware**: `require-org-member` loads the membership for `(orgId, req.user.id)`; none → `404`.
3. **Service**: role and project-membership checks.
4. **Repository**: every query on tenant data includes `WHERE organization_id = $orgId`, where the org ID comes from the verified membership.
5. **Database**: composite foreign keys make cross-tenant references impossible (a task cannot point to another org's project or assignee). See [DATABASE_DESIGN.md](DATABASE_DESIGN.md).
6. **Tests**: every tenant-scoped endpoint has a "user from org B gets 404 for org A's resource" test.

Postgres Row-Level Security is a post-MVP evaluation.

### Other controls

| Threat | Control |
|--------|---------|
| Password theft from DB leak | Argon2id hashes; passwords never logged |
| SQL injection | Only parameterized queries (`$1`, `$2`); `ORDER BY` columns from an allowlist; lint rule and review |
| Invalid input | Zod validation of params, query, and body on every endpoint; DB constraints as last line |
| CSRF | `SameSite=Lax` cookie + `Origin` header check + required `X-Requested-With` header on unsafe methods (a cross-site form cannot set custom headers) |
| CORS | Not needed: same-origin via CloudFront path routing. Locally, the Vite dev proxy keeps it same-origin. No CORS middleware means no CORS misconfiguration. |
| Brute force | Login is limited to 20 attempts per minute per connection IP. Register, password reset, proxy-aware IPs, and per-email limits come in Phase 10. |
| XSS | React escapes output; no `dangerouslySetInnerHTML`; Content-Security-Policy header |
| Secure headers | helmet (CSP, HSTS, nosniff, frame-ancestors) |
| Account enumeration | Same responses and similar timing for "unknown email" and "wrong password" |
| Secrets | `.env` locally (git-ignored); AWS Secrets Manager in cloud; GitHub OIDC instead of AWS access keys |
| Dependencies | `npm audit`, GitHub Dependency Review, Dependabot, CodeQL (free for public repos) |
| Unauthorized file access (post-MVP attachments) | Private S3 bucket, short-lived presigned URLs issued only after an authorization check, random object keys |

Rate-limit caveat: `express-rate-limit`'s default memory store is per process. With 2+ containers, limits are per container. Acceptable for MVP; post-MVP options are a Postgres-backed store or AWS WAF rate rules.

The login-only baseline uses Express's default connection IP and does not trust forwarded IP headers. Behind a proxy, callers can share that proxy's bucket until the trusted proxy chain is configured. Phase 10 covers that configuration, per-email limits, and the other credential routes.

## 8. Testing

See [TESTING_STRATEGY.md](TESTING_STRATEGY.md).

## 9. CI/CD

GitHub flow: `main` is always deployable; work happens on short-lived feature branches merged by pull request. The repository is public at https://github.com/m-bazooka/workspace.

`main` is protected. Direct pushes are rejected. A pull request must pass three required checks: `Quality gates` (CI), `Dependency review`, and `Analyze JavaScript and TypeScript` (CodeQL). The branch must also be up to date with `main`. Approving reviews are not required.

### CI (`.github/workflows/ci.yml`, job `Quality gates`, on pull request and push to main)

| Stage | What it proves |
|-------|----------------|
| `corepack enable`, `npm ci` | The lockfile installs reproducibly with the pinned npm 11.21.3 |
| `prettier --check` | Formatting is consistent |
| `eslint` | No known bug patterns or banned constructs |
| `tsc -b` | All packages type-check together, including shared contracts |
| Create `workspace_test` with `psql` | The service container does not run `docker/postgres/init.sql`, so CI creates the test database itself |
| Write a runner-only `.env`, then `npm run db:migrate` and `npm run db:migrate:test` | Migrations apply to an empty `workspace` database and to `workspace_test` (`db:migrate` reads `.env` through `node --env-file`) |
| `npm test` (one Vitest run against the Postgres service container) | Unit, component, and integration tests together: logic, components, SQL, API behavior, Phase 1 authentication, and Phase 2 organizations |
| Build web (`npm run build -w @workspace/web`) + API (`tsc -p` on both `tsconfig.build.json` files) | Production artifacts build |
| Docker image build (no push) | Dockerfile is valid |
| `npm audit --audit-level=high` | No known high-severity vulnerabilities in installed packages |
| Playwright smoke suite (later phases) | Critical journeys work end to end |

Separate workflows: `.github/workflows/dependency-review.yml` (pull requests only; fails when a pull request adds a dependency with a known high-severity vulnerability; it needs the repository dependency graph, which is enabled) and `.github/workflows/codeql.yml` (pull requests, pushes to `main`, and weekly). `.github/dependabot.yml` opens weekly update pull requests for npm, GitHub Actions, and the API's Docker base image. Image versions in `docker-compose.yml` are updated by hand.

### CD (`.github/workflows/deploy.yml`, on merge to main) — Phase 11

```mermaid
flowchart LR
  A["Merge to main"] --> B["Build API image<br/>tag = git SHA"]
  B --> C["Push to ECR<br/>(OIDC role)"]
  C --> D["Run migrations<br/>(one-off ECS task)"]
  D --> E["Deploy API to staging<br/>(ECS rolling update)"]
  E --> F["Upload web build to S3<br/>+ CloudFront invalidation"]
  F --> G["Smoke tests<br/>against staging"]
  G --> H{"Manual approval<br/>(GitHub Environment)"}
  H --> I["Same image + migrations<br/>to production"]
```

- **Build once, promote**: production runs the exact image digest tested in staging.
- **AWS credentials**: GitHub OIDC federation to an IAM role scoped to the deploy actions. No long-lived AWS keys in GitHub.
- **Migrations**: run before the new code starts, using a separate migration database role. Migrations follow **expand/contract**: add new columns/tables first, deploy code that uses them, remove old ones in a later release. This keeps the previous code version compatible, so rollback is possible.
- **Rollback**: ECS deployment circuit breaker automatically rolls back failed deployments; manual rollback = redeploy the previous task definition. Database rollback is a forward fix, not an automatic down migration in production.
- **Approval**: GitHub Environments with required reviewers (free on public repositories).

## 10. AWS deployment architecture — Phase 11+

Nothing is created in AWS without explicit approval. Terraform, state in S3 (native S3 locking).

```mermaid
flowchart TB
  User["Browser"] -->|HTTPS| CF["CloudFront<br/>(ACM certificate)"]
  CF -->|"default: /*"| S3W["S3 bucket: web build<br/>(private, Origin Access Control)"]
  CF -->|"/api/*"| ALB["Application Load Balancer<br/>public subnets"]
  subgraph VPC
    ALB --> ECS["ECS Fargate tasks: API<br/>private subnets"]
    ECS --> RDS[("RDS PostgreSQL<br/>private DB subnets")]
  end
  ECS -.->|pull image| ECR["ECR"]
  ECS -.->|secrets at start| SM["Secrets Manager"]
  ECS -.->|logs, metrics| CW["CloudWatch"]
  ECS -.->|"attachments (post-MVP)"| S3A["S3 bucket: attachments<br/>(private)"]
  ECS -.->|email| SES["SES"]
```

How it communicates:

- CloudFront is the only public entry point for users. It serves static files from S3 and forwards `/api/*` to the ALB, so browser and API share one origin (no CORS, simple cookies).
- The ALB security group accepts traffic only from CloudFront (AWS-managed prefix list) on HTTPS.
- The ECS task security group accepts traffic only from the ALB security group on the container port.
- The RDS security group accepts traffic only from the ECS task security group on 5432. RDS is not publicly accessible.
- The ECS **task execution role** may pull from ECR, read the specific secrets, and write logs. The **task role** (the app's own permissions) gets only what the app calls, e.g. `s3:GetObject/PutObject` on the attachments bucket, `ses:SendEmail`.

Environments: staging and production are separate Terraform workspaces/state files with separate databases, secrets, and buckets. Production RDS is Multi-AZ with automated backups (7–14 days) and deletion protection; staging is single-AZ.

Cost (rough, us-east-1/eu-central-1 list prices, verify in the AWS Pricing Calculator before approving): an always-on staging environment is roughly USD 60–100/month. The largest items are the NAT gateway (~USD 35+), the ALB (~USD 18+), RDS `db.t4g.micro` (~USD 15+), and Fargate (~USD 10). Options to reduce it: stop or destroy staging when not in use, or use VPC endpoints instead of NAT. We decide this together in Phase 11.

## 11. Environments and configuration

| | Local | Staging | Production |
|-|-------|---------|------------|
| Frontend | Vite dev server (proxy `/api` and `/health` → API) | S3 + CloudFront | S3 + CloudFront |
| API | `tsx watch` on host (`127.0.0.1:3001`) | ECS Fargate (1 task) | ECS Fargate (2+ tasks, 2 AZs) |
| Database | Postgres 17 in Docker Compose (host port 5433) | RDS single-AZ | RDS Multi-AZ, deletion protection |
| Email | Mailpit (Docker) | SES sandbox | SES production |
| Data | Synthetic seed | Synthetic seed | Real customer data |
| Secrets | `.env` (git-ignored) | Secrets Manager | Secrets Manager |
| Deploy | — | Automatic on merge | Manual approval |

Configuration follows the twelve-factor rule: code is identical across environments, behavior differs only by environment variables. `config/env.ts` validates them with Zod at startup and the process exits on invalid configuration. `.env.example` lists every variable with a safe placeholder.

## 12. Observability and performance

Introduced progressively:

- Phase 0: pino JSON logs with request ID; `/health/live` (process up) and `/health/ready` (database reachable).
- Phase 5+: log slow queries (> 200 ms) with query name, never with parameter values containing personal data.
- Phase 11: CloudWatch Logs, alarms on ALB 5xx rate, p95 latency, ECS CPU/memory, RDS CPU, connections, free storage; RDS Performance Insights.
- Post-MVP: error tracking (Sentry or CloudWatch-based), load testing with k6 against staging, OpenTelemetry tracing if needed.

Performance approach: define the target (section 9 of requirements), seed realistic volume (10k tasks/org), measure with `EXPLAIN (ANALYZE, BUFFERS)` and API timings, then optimize the measured bottleneck. No caching layer until measurements require one.

## 13. Development phases

Vertical slices: each phase delivers migration → API → UI → tests for one feature.

| Phase | Deliverable |
|-------|-------------|
| 0 | Foundation: git, npm workspaces, TypeScript strict, ESLint/Prettier, Docker Compose Postgres, API skeleton with health checks, web skeleton, CI workflow. Split into small steps. |
| 1 | Registration, login, logout, current user (sessions) |
| 2 | Organizations: create, list, switch, rename; app shell layout (sidebar, top bar) |
| 3 | Members and invitations; role management |
| 4 | Projects: CRUD, archive, project members, authorization |
| 5 | Tasks: CRUD, assignment, status/priority/due date, list filters/sort/pagination/search |
| 6 | Subtasks |
| 7 | Comments and activity history |
| 8 | Dashboard |
| 9 | Password recovery and profile |
| 10 | Hardening: Playwright journeys, rate limits, security review, accessibility pass, performance measurement |
| 11 | AWS staging with Terraform + CD pipeline (requires cost approval) |
| 12 | Production, monitoring, backup restore rehearsal |

## 14. Technical risks and trade-offs

| Risk / trade-off | Mitigation |
|------------------|------------|
| Raw SQL means more code and manual row mapping | Small repository functions, integration tests against real Postgres, shared helpers only when duplication is proven |
| Forgetting `organization_id` in one query leaks data | Composite FKs, repository review checklist, cross-tenant tests for every endpoint, RLS evaluation post-MVP |
| Scope creep (Jira-level features) | MVP list is fixed; new ideas go to section 7 of requirements |
| Learning curve across many technologies at once | One slice at a time; AWS deferred until the app works locally |
| AWS cost surprises | Nothing created without approval; budgets and billing alarms are the first Terraform resources |
| In-memory rate limiting with multiple containers | Documented limitation; revisit before production |
| Migration breaking running code during deploy | Expand/contract migrations; CI runs migrations from an empty database every time |
| Offset pagination slows on very deep pages | Acceptable at MVP scale; keyset pagination for feeds already |
| npm workspaces lack task caching (vs Turborepo/Nx) | Acceptable for 3 packages; revisit if CI becomes slow |
