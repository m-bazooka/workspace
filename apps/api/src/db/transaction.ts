import type { Pool, PoolClient } from "pg";

export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let discardClient = false;
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The original failure is the useful one. If ROLLBACK also fails, the
      // connection is in an unknown state: destroy it instead of reusing it.
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}
