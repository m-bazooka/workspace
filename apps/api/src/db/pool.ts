import pg from "pg";

const CONNECTION_TIMEOUT_MS = 5_000;

export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({
    connectionString,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });
}

export async function closePool(pool: pg.Pool): Promise<void> {
  await pool.end();
}
