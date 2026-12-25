import type {
  Organization,
  OrganizationListItem,
  OrganizationMembership,
  OrganizationRole,
} from "@workspace/contracts";
import type { Pool, PoolClient } from "pg";

export type Queryable = Pick<Pool, "query">;

interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  created_by: string;
  created_at: Date;
}

interface MembershipRow {
  organization_id: string;
  name: string;
  slug: string;
  role: OrganizationRole;
}

interface ListItemRow {
  id: string;
  name: string;
  slug: string;
  created_at: Date;
  role: OrganizationRole;
}

function toMembership(row: MembershipRow): OrganizationMembership {
  return {
    organizationId: row.organization_id,
    name: row.name,
    slug: row.slug,
    role: row.role,
  };
}

function toListItem(row: ListItemRow): OrganizationListItem {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdAt: row.created_at.toISOString(),
    role: row.role,
  };
}

export async function insertOrganization(
  client: PoolClient,
  input: { name: string; slug: string; createdBy: string },
): Promise<Omit<Organization, "role">> {
  const { rows } = await client.query<OrganizationRow>(
    `INSERT INTO organizations (name, slug, created_by)
     VALUES ($1, $2, $3)
     RETURNING id, name, slug, created_by, created_at`,
    [input.name, input.slug, input.createdBy],
  );
  const row = rows[0];
  if (!row) {
    throw new Error("Organization insert did not return a row.");
  }
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
  };
}

export async function insertOwnerMembership(
  client: PoolClient,
  organizationId: string,
  userId: string,
): Promise<void> {
  await client.query(
    `INSERT INTO organization_members (organization_id, user_id, role)
     VALUES ($1, $2, 'owner')`,
    [organizationId, userId],
  );
}

export async function findMembership(
  database: Queryable,
  organizationId: string,
  userId: string,
): Promise<OrganizationMembership | null> {
  const { rows } = await database.query<MembershipRow>(
    `SELECT organizations.id AS organization_id, organizations.name, organizations.slug,
            organization_members.role
     FROM organization_members
     JOIN organizations ON organizations.id = organization_members.organization_id
     WHERE organization_members.organization_id = $1
       AND organization_members.user_id = $2`,
    [organizationId, userId],
  );
  const row = rows[0];
  return row ? toMembership(row) : null;
}

export async function listMembershipsForUser(
  database: Queryable,
  userId: string,
): Promise<OrganizationMembership[]> {
  const { rows } = await database.query<MembershipRow>(
    `SELECT organizations.id AS organization_id, organizations.name, organizations.slug,
            organization_members.role
     FROM organization_members
     JOIN organizations ON organizations.id = organization_members.organization_id
     WHERE organization_members.user_id = $1
     ORDER BY organizations.name, organizations.id`,
    [userId],
  );
  return rows.map(toMembership);
}

export async function findOrganizationById(
  database: Queryable,
  organizationId: string,
): Promise<Omit<Organization, "role"> | null> {
  const { rows } = await database.query<OrganizationRow>(
    `SELECT id, name, slug, created_by, created_at
     FROM organizations
     WHERE id = $1`,
    [organizationId],
  );
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
  };
}

export async function updateOrganizationName(
  database: Queryable,
  organizationId: string,
  name: string,
): Promise<Omit<Organization, "role"> | null> {
  const { rows } = await database.query<OrganizationRow>(
    `UPDATE organizations
     SET name = $2
     WHERE id = $1
     RETURNING id, name, slug, created_by, created_at`,
    [organizationId, name],
  );
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listOrganizationsForUser(
  database: Queryable,
  userId: string,
): Promise<OrganizationListItem[]> {
  const { rows } = await database.query<ListItemRow>(
    `SELECT organizations.id, organizations.name, organizations.slug, organizations.created_at,
            organization_members.role
     FROM organization_members
     JOIN organizations ON organizations.id = organization_members.organization_id
     WHERE organization_members.user_id = $1
     ORDER BY organizations.name, organizations.id`,
    [userId],
  );
  return rows.map(toListItem);
}
