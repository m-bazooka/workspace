import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { truncateTestTables } from "../test/database.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

describe("organizations and organization_members constraints", () => {
  let client: pg.Client;

  beforeAll(async () => {
    await truncateTestTables();
    client = new pg.Client({ connectionString: testDatabaseUrl });
    await client.connect();
  });

  beforeEach(async () => {
    await truncateTestTables();
  });

  afterAll(async () => {
    await client.end();
  });

  async function insertUser(email: string): Promise<string> {
    const result = await client.query<{ id: string }>(
      `INSERT INTO users (email, display_name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [email, "Alex", "test-hash"],
    );
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error("insertUser did not return an id");
    }
    return id;
  }

  async function insertOrganization(createdBy: string, slug: string): Promise<string> {
    const result = await client.query<{ id: string }>(
      `INSERT INTO organizations (name, slug, created_by)
       VALUES ($1, $2, $3)
       RETURNING id`,
      ["Acme Studio", slug, createdBy],
    );
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error("insertOrganization did not return an id");
    }
    return id;
  }

  it("stores a membership for an existing user and organization", async () => {
    const userId = await insertUser("alex@example.com");
    const organizationId = await insertOrganization(userId, "acme-studio");

    await client.query(
      `INSERT INTO organization_members (organization_id, user_id, role)
       VALUES ($1, $2, $3)`,
      [organizationId, userId, "owner"],
    );

    const result = await client.query<{ role: string }>(
      `SELECT role FROM organization_members
       WHERE organization_id = $1 AND user_id = $2`,
      [organizationId, userId],
    );
    expect(result.rows).toEqual([{ role: "owner" }]);
  });

  it("rejects a membership whose user does not exist", async () => {
    const ownerId = await insertUser("owner@example.com");
    const organizationId = await insertOrganization(ownerId, "acme-studio");
    const missingUserId = "00000000-0000-4000-8000-000000000001";

    await expect(
      client.query(
        `INSERT INTO organization_members (organization_id, user_id, role)
         VALUES ($1, $2, $3)`,
        [organizationId, missingUserId, "member"],
      ),
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("rejects a membership whose organization does not exist", async () => {
    const userId = await insertUser("alex@example.com");
    const missingOrganizationId = "00000000-0000-4000-8000-000000000002";

    await expect(
      client.query(
        `INSERT INTO organization_members (organization_id, user_id, role)
         VALUES ($1, $2, $3)`,
        [missingOrganizationId, userId, "member"],
      ),
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("rejects a role outside owner, admin, and member", async () => {
    const userId = await insertUser("alex@example.com");
    const organizationId = await insertOrganization(userId, "acme-studio");

    await expect(
      client.query(
        `INSERT INTO organization_members (organization_id, user_id, role)
         VALUES ($1, $2, $3)`,
        [organizationId, userId, "guest"],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
