import type { LoginRequest, PublicUser, RegisterRequest } from "@workspace/contracts";
import pg, { type Pool } from "pg";
import { withTransaction } from "../../db/transaction.js";
import { ConflictError, UnauthorizedError } from "../../shared/errors.js";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "./password.js";
import { createSession, deleteSession } from "./session.repository.js";
import { hashSessionToken } from "./session.js";
import { findUserCredentials, insertUser } from "./user.repository.js";

type AuthSession = { user: PublicUser; token: string };

function authDatabaseError(operation: string, error: unknown): unknown {
  if (error instanceof pg.DatabaseError) {
    // PostgreSQL diagnostics can include row values, including stored hashes.
    return new Error(`${operation} database operation failed (SQLSTATE ${error.code}).`);
  }
  return error;
}

export async function register(
  database: Pool,
  { email, displayName, password }: RegisterRequest,
): Promise<AuthSession> {
  // Hash before opening a transaction so the CPU work doesn't hold a connection.
  const passwordHash = await hashPassword(password);
  try {
    return await withTransaction(database, async (client) => {
      const user = await insertUser(client, { email, displayName, passwordHash });
      const { token } = await createSession(client, user.id);
      return { user, token };
    });
  } catch (error) {
    if (
      error instanceof pg.DatabaseError &&
      error.code === "23505" &&
      error.constraint === "users_email_lower_key"
    ) {
      throw new ConflictError("An account with this email already exists.");
    }
    throw authDatabaseError("Registration", error);
  }
}

export async function login(
  database: Pool,
  { email, password }: LoginRequest,
  previousToken: string | undefined,
): Promise<AuthSession> {
  try {
    const credentials = await findUserCredentials(database, email);
    // Both failed credential paths do one Argon2id verification.
    const matches = await verifyPassword(
      password,
      credentials?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!credentials || !matches) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const { user } = credentials;
    if (previousToken === undefined) {
      const { token } = await createSession(database, user.id);
      return { user, token };
    }

    // Rotate only the session presented by this browser; preserve other devices.
    return await withTransaction(database, async (client) => {
      const { token } = await createSession(client, user.id);
      await deleteSession(client, hashSessionToken(previousToken));
      return { user, token };
    });
  } catch (error) {
    throw authDatabaseError("Login", error);
  }
}

export async function logout(database: Pool, token: string | undefined): Promise<void> {
  if (token === undefined) {
    return;
  }
  try {
    await deleteSession(database, hashSessionToken(token));
  } catch (error) {
    throw authDatabaseError("Logout", error);
  }
}
