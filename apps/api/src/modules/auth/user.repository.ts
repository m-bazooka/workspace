import type { PublicUser, RegisterRequest } from "@workspace/contracts";
import type { PoolClient } from "pg";

type NewUser = Pick<RegisterRequest, "email" | "displayName"> & { passwordHash: string };

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  created_at: Date;
}

export async function insertUser(client: PoolClient, user: NewUser): Promise<PublicUser> {
  const { rows } = await client.query<UserRow>(
    `INSERT INTO users (email, display_name, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, email, display_name, created_at`,
    [user.email, user.displayName, user.passwordHash],
  );
  const row = rows[0];
  if (!row) {
    throw new Error("User insert did not return a row.");
  }
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at.toISOString(),
  };
}
