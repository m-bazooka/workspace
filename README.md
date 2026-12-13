# WorkSpace

A multi-tenant project management SaaS: organizations, members, projects, tasks, comments, activity, and a dashboard. Built as a production-oriented, educational full-stack project with React, Express, PostgreSQL, and AWS.

## Status

Phase: **design complete, implementation not started.** The next step is Phase 0 (repository foundation). See [Development phases](docs/ARCHITECTURE.md#13-development-phases).

## Documentation

| Document | Contents |
|----------|----------|
| [Project requirements](docs/PROJECT_REQUIREMENTS.md) | Product, users, MVP scope, roles and permissions, functional and non-functional requirements, journeys, screens |
| [Architecture](docs/ARCHITECTURE.md) | Stack, repository layout, frontend and backend layers, API design, security, CI/CD, AWS, environments, phases, risks |
| [Database design](docs/DATABASE_DESIGN.md) | ER diagram, constraints, indexes, tenant isolation, transactions, migrations, seed data |
| [Testing strategy](docs/TESTING_STRATEGY.md) | Test types, tools, required scenarios, where tests run |
| [Architecture Decision Records](docs/adr/) | Why key decisions were made |

### Decisions

- [ADR-0001](docs/adr/0001-modular-monolith-npm-workspaces.md) Modular monolith in an npm workspaces monorepo
- [ADR-0002](docs/adr/0002-raw-sql-pg-node-pg-migrate.md) Parameterized SQL with node-postgres and node-pg-migrate
- [ADR-0003](docs/adr/0003-server-side-sessions.md) Server-side sessions with HttpOnly cookies
- [ADR-0004](docs/adr/0004-tenant-isolation.md) Shared-schema multi-tenancy, organization as tenant
- [ADR-0005](docs/adr/0005-ui-shadcn-tailwind.md) shadcn/ui with Tailwind CSS
- [ADR-0006](docs/adr/0006-api-conventions.md) REST conventions, shared Zod contracts, generated OpenAPI

## Getting started

Setup instructions are added in Phase 0, when there is something to run. Prerequisites will be Node.js 24 LTS, npm, Docker Desktop, and Git.
