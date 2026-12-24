import type { PublicUser } from "@workspace/contracts";
import type { Pool } from "pg";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_ABSOLUTE_SECONDS,
  SESSION_IDLE_SECONDS,
  SESSION_REFRESH_SECONDS,
} from "./session.js";

// Both a pool and a transaction client can run these queries.
export type SessionDatabase = Pick<Pool, "query">;

interface ActiveSessionRow {
  session_id: string;
  user_id: string;
  email: string;
  display_name: string;
  user_created_at: Date;
  refresh_due: boolean;
}

interface ActiveSession {
  id: string;
  user: PublicUser;
  refreshDue: boolean;
}

export async function createSession(
  database: SessionDatabase,
  userId: string,
): Promise<{ id: string; token: string }> {
  const token = generateSessionToken();
  const { rows } = await database.query<{ id: string }>(
    `INSERT INTO sessions (user_id, token_hash, expires_at, last_seen_at, created_at)
     VALUES (
       $1, $2, statement_timestamp() + $3::integer * interval '1 second',
       statement_timestamp(), statement_timestamp()
     )
     RETURNING id`,
    [userId, hashSessionToken(token), SESSION_ABSOLUTE_SECONDS],
  );
  const session = rows[0];
  if (!session) {
    throw new Error("Session insert did not return an ID.");
  }
  return { id: session.id, token };
}

export async function findActiveSession(
  database: SessionDatabase,
  tokenHash: Buffer,
): Promise<ActiveSession | null> {
  const { rows } = await database.query<ActiveSessionRow>(
    `SELECT s.id AS session_id, u.id AS user_id, u.email, u.display_name,
            u.created_at AS user_created_at,
            s.last_seen_at <= statement_timestamp() - $3::integer * interval '1 second'
              AS refresh_due
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.expires_at > statement_timestamp()
       AND s.last_seen_at > statement_timestamp() - $2::integer * interval '1 second'`,
    [tokenHash, SESSION_IDLE_SECONDS, SESSION_REFRESH_SECONDS],
  );
  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.session_id,
    refreshDue: row.refresh_due,
    user: {
      id: row.user_id,
      email: row.email,
      displayName: row.display_name,
      createdAt: row.user_created_at.toISOString(),
    },
  };
}

export async function refreshSession(database: SessionDatabase, sessionId: string): Promise<void> {
  // Recheck expiry and the refresh interval in the UPDATE. Another request may
  // have refreshed or deleted the session since the initial read.
  await database.query(
    `UPDATE sessions
     SET last_seen_at = statement_timestamp()
     WHERE id = $1
       AND expires_at > statement_timestamp()
       AND last_seen_at > statement_timestamp() - $2::integer * interval '1 second'
       AND last_seen_at <= statement_timestamp() - $3::integer * interval '1 second'`,
    [sessionId, SESSION_IDLE_SECONDS, SESSION_REFRESH_SECONDS],
  );
}

export async function deleteSession(database: SessionDatabase, tokenHash: Buffer): Promise<void> {
  await database.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
}
