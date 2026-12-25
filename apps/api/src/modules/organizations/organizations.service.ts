import type {
  CreateOrganizationRequest,
  Organization,
  OrganizationListItem,
  OrganizationMembership,
} from "@workspace/contracts";
import pg, { type Pool } from "pg";
import { withTransaction } from "../../db/transaction.js";
import { ConflictError } from "../../shared/errors.js";
import {
  findMembership,
  insertOrganization,
  insertOwnerMembership,
  listMembershipsForUser,
  listOrganizationsForUser,
} from "./organizations.repository.js";
import { organizationSlugCandidate, slugifyOrganizationName } from "./slug.js";

const MAX_SLUG_ATTEMPTS = 50;

function organizationsDatabaseError(operation: string, error: unknown): unknown {
  if (error instanceof pg.DatabaseError) {
    return new Error(`${operation} database operation failed (SQLSTATE ${error.code}).`);
  }
  return error;
}

function isSlugConflict(error: unknown): boolean {
  return (
    error instanceof pg.DatabaseError &&
    error.code === "23505" &&
    error.constraint === "organizations_slug_key"
  );
}

export async function createOrganization(
  database: Pool,
  userId: string,
  { name }: CreateOrganizationRequest,
): Promise<Organization> {
  const baseSlug = slugifyOrganizationName(name);

  // A unique violation aborts a PostgreSQL transaction, so each slug attempt
  // is its own transaction. The organization and owner membership still commit
  // together.
  for (let attempt = 1; attempt <= MAX_SLUG_ATTEMPTS; attempt += 1) {
    const slug = organizationSlugCandidate(baseSlug, attempt);
    try {
      return await withTransaction(database, async (client) => {
        const organization = await insertOrganization(client, {
          name,
          slug,
          createdBy: userId,
        });
        await insertOwnerMembership(client, organization.id, userId);
        return { ...organization, role: "owner" };
      });
    } catch (error) {
      if (isSlugConflict(error)) {
        continue;
      }
      throw organizationsDatabaseError("Create organization", error);
    }
  }

  throw new ConflictError("Could not allocate a unique organization slug.");
}

export async function listOrganizations(
  database: Pool,
  userId: string,
): Promise<OrganizationListItem[]> {
  try {
    return await listOrganizationsForUser(database, userId);
  } catch (error) {
    throw organizationsDatabaseError("List organizations", error);
  }
}

export async function listCurrentUserMemberships(
  database: Pool,
  userId: string,
): Promise<OrganizationMembership[]> {
  try {
    return await listMembershipsForUser(database, userId);
  } catch (error) {
    throw organizationsDatabaseError("List memberships", error);
  }
}

export async function loadMembership(
  database: Pool,
  organizationId: string,
  userId: string,
): Promise<OrganizationMembership | null> {
  try {
    return await findMembership(database, organizationId, userId);
  } catch (error) {
    throw organizationsDatabaseError("Load membership", error);
  }
}
