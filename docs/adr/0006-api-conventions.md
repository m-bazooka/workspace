# ADR-0006: REST API conventions, shared Zod contracts, generated OpenAPI

- Status: Accepted
- Date: 2026-12-02

## Context

Frontend and backend must agree on request and response shapes. The backend must validate all input independently. API documentation must stay accurate.

## Decision

- REST over JSON under `/api/v1`. Tenant resources nested under `/organizations/:orgId`.
- Zod schemas for requests and responses live in `packages/contracts`. The backend validates with them; the frontend reuses them in forms and for types.
- OpenAPI 3.1 is **generated** from those schemas (`@asteasolutions/zod-to-openapi`) and served with Swagger UI outside production. No hand-written `API_SPECIFICATION.md`.
- Errors: RFC 9457 Problem Details with `requestId`.
- Status codes, pagination (offset for tables, cursor for feeds), filtering, sorting allowlists, and optimistic concurrency with `version` as described in ARCHITECTURE.md section 6.
- Versioning: additive changes stay in v1; breaking changes introduce `/api/v2` alongside v1 during migration.

## Alternatives considered

| Option | Trade-off |
|--------|-----------|
| tRPC | End-to-end types with no schema duplication, but not REST, ties clients to TypeScript, and no standard OpenAPI |
| GraphQL | Flexible queries; adds schema, resolver, N+1 and caching complexity not needed for this UI |
| Hand-written OpenAPI + generated TypeScript | OpenAPI as source of truth is good for multi-language teams; here Zod-first avoids two sources of truth |
| Separate types for frontend and backend | Drift and duplicated validation rules |

## Consequences

- Changing a contract shows type errors in both apps in the same PR.
- Contracts package must stay framework-free.
- Response schemas are also tested, so the API cannot accidentally leak fields (e.g. `password_hash`).
