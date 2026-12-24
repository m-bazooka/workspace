import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { truncateTestTables } from "../test/database.js";
import { createPool } from "./pool.js";
import { withTransaction } from "./transaction.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

describe("withTransaction", () => {
  let pool: Pool;

  beforeAll(async () => {
    await truncateTestTables();
    pool = createPool(testDatabaseUrl);
    await pool.query("DROP TABLE IF EXISTS transaction_probe");
    await pool.query("CREATE TABLE transaction_probe (id serial PRIMARY KEY, label text NOT NULL)");
  });

  afterAll(async () => {
    try {
      await pool.query("DROP TABLE IF EXISTS transaction_probe");
    } finally {
      await pool.end();
    }
  });

  async function countRows(label: string): Promise<number> {
    const result = await pool.query<{ count: string }>(
      "SELECT count(*) FROM transaction_probe WHERE label = $1",
      [label],
    );
    return Number(result.rows[0]?.count);
  }

  it("commits when the callback succeeds", async () => {
    const value = await withTransaction(pool, async (client) => {
      await client.query("INSERT INTO transaction_probe (label) VALUES ($1)", ["committed"]);
      return "done";
    });

    expect(value).toBe("done");
    // pool.query uses a different connection, so it only sees committed data.
    expect(await countRows("committed")).toBe(1);
  });

  it("rolls back and rethrows the original error when the callback throws", async () => {
    const failure = new Error("boom");

    await expect(
      withTransaction(pool, async (client) => {
        await client.query("INSERT INTO transaction_probe (label) VALUES ($1)", ["rolled-back"]);
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(await countRows("rolled-back")).toBe(0);
  });
});
