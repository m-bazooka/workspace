# ADR-0001: Modular monolith in an npm workspaces monorepo

- Status: Accepted
- Date: 2026-12-02

## Context

WorkSpace is built by one engineer (with AI assistance) and has strongly related data: organizations own projects, projects own tasks. Frontend and backend share request and response shapes. The project is also a learning vehicle, so operational complexity should grow only when needed.

## Decision

1. **Modular monolith**: one Express API deployable with feature modules (`auth`, `organizations`, `projects`, `tasks`, ...), one React SPA, one PostgreSQL database.
2. **Monorepo with npm workspaces**: `apps/web`, `apps/api`, `packages/contracts`.

Modules call each other only through their service functions, never by querying another module's tables directly from a repository outside that module. Shared SQL joins for read models (e.g. dashboard) live in the module that owns the read model.

## Alternatives considered

| Option | Why not now |
|--------|-------------|
| Microservices | Network calls, distributed transactions, separate deployments, and observability overhead for a single team and single database |
| Separate repositories for web and api | Contract changes need coordinated releases and a published package |
| pnpm workspaces | Faster and stricter, but another tool to install; npm is already present and sufficient for 3 packages |
| Turborepo / Nx | Task caching and graphs pay off with many packages; unnecessary for 3 |

## Consequences

- One pull request can change contract, backend, frontend, and tests together, verified by one CI run.
- A single deployable is simpler to run, debug, and roll back.
- Module boundaries depend on discipline and code review rather than network separation.
- If CI becomes slow, revisit pnpm or Turborepo.
