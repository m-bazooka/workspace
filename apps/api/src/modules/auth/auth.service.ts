import type { PublicUser, RegisterRequest } from "@workspace/contracts";
import pg, { type Pool } from "pg";
import { withTransaction } from "../../db/transaction.js";
import { ConflictError } from "../../shared/errors.js";
import { hashPassword } from "./password.js";
import { createSession } from "./session.repository.js";
import { insertUser } from "./user.repository.js";

export async function register(
  database: Pool,
  { email, displayName, password }: RegisterRequest,
): Promise<{ user: PublicUser; token: string }> {
  // Hash before opening a transaction so the CPU work doesn't hold a connection.
  const passwordHash = await hashPassword(password);
  try {
    return await withTransaction(database, async (client) => {
      const user = await insertUser(client, { email, displayName, passwordHash });
      const { token } = await createSession(client, user.id);
      return { user, token };
    });
  } catch (error) {
    if (error instanceof pg.DatabaseError) {
      if (error.code === "23505" && error.constraint === "users_email_lower_key") {
        throw new ConflictError("An account with this email already exists.");
      }

      // PostgreSQL diagnostics can include row values, including stored hashes.
      // eslint-disable-next-line preserve-caught-error -- The logger must not serialize the original cause.
      throw new Error(`Registration database operation failed (SQLSTATE ${error.code}).`);
    }
    throw error;
  }
}
