import { problemDetailsSchema, publicUserSchema } from "@workspace/contracts";
import express from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPool } from "../db/pool.js";
import { createSession, deleteSession } from "../modules/auth/session.repository.js";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from "../modules/auth/session.js";
import { truncateTestTables } from "../test/database.js";
import { authenticate } from "./authenticate.js";
import { errorHandler } from "./error-handler.js";
import { requestId } from "./request-id.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

const database = createPool(testDatabaseUrl);
const user = {
  id: "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61",
  email: "alex@example.com",
  displayName: "Alex",
  createdAt: "2026-12-24T11:00:00.000Z",
};

const app = express();
app.use(requestId);
app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
app.get("/protected", authenticate(database), (req, res) => {
  res.json(req.user);
});
app.use(errorHandler);

function getProtected(token: string) {
  return request(app).get("/protected").set("Cookie", `${SESSION_COOKIE_NAME}=${token}`);
}

async function getSessionRow(id: string) {
  const { rows } = await database.query<{
    token_hash: Buffer;
    created_at: Date;
    last_seen_at: Date;
    expires_at: Date;
  }>("SELECT token_hash, created_at, last_seen_at, expires_at FROM sessions WHERE id = $1", [id]);
  const row = rows[0];
  if (!row) {
    throw new Error("Expected a session row.");
  }
  return row;
}

describe("authenticate with PostgreSQL", () => {
  beforeEach(async () => {
    await truncateTestTables();
    await database.query(
      `INSERT INTO users (id, email, display_name, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, user.email, user.displayName, "test-password-hash", user.createdAt],
    );
  });

  afterAll(() => database.end());

  it("authenticates with a token whose hash is stored and exposes only the public user", async () => {
    const { id, token } = await createSession(database, user.id);
    const row = await getSessionRow(id);
    expect(row.token_hash).toEqual(hashSessionToken(token));
    expect(row.token_hash).toHaveLength(32);
    expect(row.last_seen_at).toEqual(row.created_at);
    expect(row.expires_at.getTime() - row.created_at.getTime()).toBe(30 * 24 * 60 * 60 * 1000);

    const response = await getProtected(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(user);
    expect(publicUserSchema.parse(response.body)).toEqual(user);
    expect((await getSessionRow(id)).last_seen_at).toEqual(row.last_seen_at);
  });

  it("returns the same 401 for a missing, malformed, or unknown token", async () => {
    const responses = await Promise.all([
      request(app).get("/protected"),
      getProtected("invalid"),
      getProtected(generateSessionToken()),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
      const { requestId: id, ...problem } = problemDetailsSchema.parse(response.body);
      expect(id).toBe(response.headers["x-request-id"]);
      expect(problem).toEqual({
        type: "https://workspace.dev/problems/unauthorized",
        title: "Unauthorized",
        status: 401,
        detail: "Authentication is required.",
      });
    }
  });

  it("rejects an idle-expired session without refreshing it", async () => {
    const { id, token } = await createSession(database, user.id);
    await database.query(
      `UPDATE sessions
       SET created_at = now() - interval '8 days',
           last_seen_at = now() - interval '7 days',
           expires_at = now() + interval '22 days'
       WHERE id = $1`,
      [id],
    );
    const before = await getSessionRow(id);

    expect((await getProtected(token)).status).toBe(401);
    expect((await getSessionRow(id)).last_seen_at).toEqual(before.last_seen_at);
  });

  it("rejects an absolutely expired session even with recent activity", async () => {
    const { id, token } = await createSession(database, user.id);
    await database.query(
      `UPDATE sessions
       SET created_at = now() - interval '30 days', expires_at = now()
       WHERE id = $1`,
      [id],
    );

    expect((await getProtected(token)).status).toBe(401);
  });

  it("refreshes activity when due, without extending expiry or refreshing again immediately", async () => {
    const { id, token } = await createSession(database, user.id);
    await database.query(
      `UPDATE sessions
       SET created_at = now() - interval '1 day',
           last_seen_at = now() - interval '6 minutes',
           expires_at = now() + interval '29 days'
       WHERE id = $1`,
      [id],
    );
    const before = await getSessionRow(id);

    expect((await getProtected(token)).status).toBe(200);
    const refreshed = await getSessionRow(id);
    expect(refreshed.last_seen_at.getTime()).toBeGreaterThan(before.last_seen_at.getTime());
    expect(refreshed.expires_at).toEqual(before.expires_at);

    expect((await getProtected(token)).status).toBe(200);
    expect((await getSessionRow(id)).last_seen_at).toEqual(refreshed.last_seen_at);
  });

  it("invalidates the old token immediately after session deletion", async () => {
    const { token } = await createSession(database, user.id);
    expect((await getProtected(token)).status).toBe(200);

    await deleteSession(database, hashSessionToken(token));
    expect((await getProtected(token)).status).toBe(401);
  });
});
