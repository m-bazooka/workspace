import pg from "pg";

function requireTestDatabaseUrl(): string {
  const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
  }
  return testDatabaseUrl;
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

/**
 * Empties application tables in workspace_test and leaves pgmigrations in place.
 * Call this at the start of a test file so one file cannot see another file's rows.
 */
export async function truncateTestTables(): Promise<void> {
  const client = new pg.Client({ connectionString: requireTestDatabaseUrl() });
  await client.connect();
  try {
    const result = await client.query<{ tablename: string }>(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public' AND tablename <> 'pgmigrations'
       ORDER BY tablename`,
    );
    if (result.rows.length === 0) {
      return;
    }
    const tables = result.rows.map((row) => quoteIdentifier(row.tablename)).join(", ");
    await client.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
  } finally {
    await client.end();
  }
}
