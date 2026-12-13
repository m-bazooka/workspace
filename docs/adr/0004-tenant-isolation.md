# ADR-0004: Shared-schema multi-tenancy with organization as the tenant

- Status: Accepted
- Date: 2026-12-02

## Context

Many organizations use the same application. One organization's users must never read or modify another organization's data. Workspaces (a level between organization and project) were requested as a product idea.

## Decision

- **Tenant = organization.** All tenants share one database and one schema; tenant-owned rows carry `organization_id`.
- Isolation is enforced in layers: `:orgId` in the URL → membership middleware (404 if not a member) → service permission checks → `WHERE organization_id = $1` in every repository query → composite foreign keys that include `organization_id` → cross-tenant tests for every endpoint.
- **Workspaces are deferred** to post-MVP. The MVP hierarchy is Organization → Project → Task. Adding workspaces later is an additive migration (`workspaces` table + nullable `projects.workspace_id`).

## Alternatives considered

| Option | Trade-off |
|--------|-----------|
| Database per tenant | Strongest isolation, but migrations, connections, and cost multiply per customer |
| Schema per tenant | Middle ground; migrations per schema, harder reporting and pooling |
| PostgreSQL Row-Level Security (RLS) | Database enforces read isolation even if a query forgets the filter. Requires setting a tenant variable per transaction and careful pool handling. **Evaluate post-MVP as an additional layer** once the team understands the base model |
| Include Workspaces in MVP | Adds a second membership and role level before the base model is proven |

## Consequences

- Simple operations: one database, one migration path.
- Correctness depends on every query including the tenant filter, so this is a primary code-review checklist item and has dedicated tests.
- Composite foreign keys make cross-tenant references impossible at the database level.
