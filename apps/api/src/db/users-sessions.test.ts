import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { truncateTestTables } from "../test/database.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

describe("users and sessions constraints", () => {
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

  async function insertUser(email: string, displayName: string): Promise<string> {
    const result = await client.query<{ id: string }>(
      `INSERT INTO users (email, display_name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [email, displayName, "test-hash"],
    );
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error("insertUser did not return an id");
    }
    return id;
  }

  it("rejects a duplicate email that differs only by case", async () => {
    await insertUser("Alex@example.com", "Alex");

    await expect(insertUser("alex@example.com", "Alex Again")).rejects.toMatchObject({
      code: "23505",
    });
  });

  it("rejects a session whose user does not exist", async () => {
    const missingUserId = "00000000-0000-4000-8000-000000000001";

    await expect(
      client.query(
        `INSERT INTO sessions (user_id, token_hash, expires_at)
         VALUES ($1, $2, now() + interval '1 day')`,
        [missingUserId, Buffer.from("token-hash")],
      ),
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("rejects a display name outside 1 to 100 characters", async () => {
    await expect(insertUser("short@example.com", "")).rejects.toMatchObject({ code: "23514" });
    await expect(insertUser("long@example.com", "a".repeat(101))).rejects.toMatchObject({
      code: "23514",
    });
  });
});
