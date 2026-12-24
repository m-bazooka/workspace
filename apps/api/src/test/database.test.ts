import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { truncateTestTables } from "./database.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

describe("workspace_test migrations", () => {
  let client: pg.Client;

  beforeAll(async () => {
    client = new pg.Client({ connectionString: testDatabaseUrl });
    await client.connect();
    await truncateTestTables();
  });

  afterAll(async () => {
    await client.query("DROP TABLE IF EXISTS truncate_probe");
    await client.end();
  });

  it("has the pgmigrations table after the test database is migrated", async () => {
    const result = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM pg_tables
         WHERE schemaname = 'public' AND tablename = 'pgmigrations'
       ) AS exists`,
    );

    expect(result.rows[0]?.exists).toBe(true);
  });

  it("truncates application tables and keeps pgmigrations", async () => {
    await client.query("CREATE TABLE truncate_probe (id serial PRIMARY KEY, label text NOT NULL)");
    await client.query("INSERT INTO truncate_probe (label) VALUES ($1)", ["before"]);

    await truncateTestTables();

    const remaining = await client.query<{ count: string }>("SELECT count(*) FROM truncate_probe");
    expect(Number(remaining.rows[0]?.count)).toBe(0);

    const migrations = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM pg_tables
         WHERE schemaname = 'public' AND tablename = 'pgmigrations'
       ) AS exists`,
    );
    expect(migrations.rows[0]?.exists).toBe(true);
  });
});
