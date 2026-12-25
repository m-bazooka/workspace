import { problemDetailsSchema, publicUserSchema } from "@workspace/contracts";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { createPool } from "../../db/pool.js";
import { truncateTestTables } from "../../test/database.js";
import { verifyPassword } from "./password.js";
import { findActiveSession } from "./session.repository.js";
import * as session from "./session.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

const database = createPool(testDatabaseUrl);
const appOrigin = "https://app.example.com";
const path = "/api/v1/auth/register";
const silentLogger = pino({ level: "silent" });
const app = createApp({ logger: silentLogger, appOrigin, database, environment: "test" });
const payload = {
  email: "  Alex@Example.COM  ",
  displayName: "  Alex  ",
  password: " a long test password ",
};
const normalizedEmail = "alex@example.com";

function postRegister(target = app) {
  return request(target)
    .post(path)
    .set("Origin", appOrigin)
    .set("X-Requested-With", "XMLHttpRequest");
}

function getSessionCookie(header: unknown) {
  if (!Array.isArray(header) || header.length !== 1) {
    throw new Error("Expected one Set-Cookie header.");
  }
  const cookie: unknown = header[0];
  if (typeof cookie !== "string") {
    throw new Error("Expected a cookie string.");
  }
  const [cookiePair, ...attributes] = cookie.split("; ");
  const token = session.readSessionToken(cookiePair);
  if (!token) {
    throw new Error("Expected a valid session token.");
  }
  return { token, attributes };
}

async function rowCounts() {
  const { rows } = await database.query<{ users: number; sessions: number }>(
    `SELECT (SELECT count(*)::int FROM users) AS users,
            (SELECT count(*)::int FROM sessions) AS sessions`,
  );
  return rows[0];
}

describe("POST /api/v1/auth/register", () => {
  beforeEach(truncateTestTables);
  afterAll(() => database.end());

  it("returns only the public user, persists both hashes, and sets a secure session cookie", async () => {
    const logs: string[] = [];
    const logger = pino({}, { write: (line) => logs.push(line) });
    const loggedApp = createApp({ logger, appOrigin, database, environment: "test" });

    const response = await postRegister(loggedApp).send(payload);

    expect(response.status).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    const { token, attributes } = getSessionCookie(response.headers["set-cookie"]);
    expect(attributes).toEqual(
      expect.arrayContaining([
        "Path=/",
        "HttpOnly",
        "Secure",
        "SameSite=Lax",
        `Max-Age=${session.SESSION_ABSOLUTE_SECONDS}`,
      ]),
    );
    expect(attributes.some((attribute) => attribute.startsWith("Domain="))).toBe(false);

    const user = publicUserSchema.parse(response.body);
    expect(response.body).toEqual({
      id: user.id,
      email: normalizedEmail,
      displayName: "Alex",
      createdAt: user.createdAt,
    });
    const { rows } = await database.query<{
      email: string;
      display_name: string;
      password_hash: string;
      created_at: Date;
      token_hash: Buffer;
    }>(
      `SELECT u.email, u.display_name, u.password_hash, u.created_at, s.token_hash
       FROM users u JOIN sessions s ON s.user_id = u.id
       WHERE u.id = $1`,
      [user.id],
    );
    expect(rows).toHaveLength(1);
    const [row] = rows;
    if (!row) {
      throw new Error("Expected a persisted user and session.");
    }
    expect(row.email).toBe(normalizedEmail);
    expect(row.display_name).toBe("Alex");
    expect(row.created_at.toISOString()).toBe(user.createdAt);
    expect(row.password_hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(payload.password, row.password_hash)).toBe(true);
    expect(await verifyPassword(payload.password.trim(), row.password_hash)).toBe(false);
    expect(row.token_hash).toEqual(session.hashSessionToken(token));
    expect((await findActiveSession(database, row.token_hash))?.user).toEqual(user);

    const output = logs.join("\n");
    expect(output).toContain("request completed");
    expect(output).not.toContain(payload.password);
    expect(output).not.toContain(token);
    expect(output).not.toContain(row.password_hash);
    expect(output).not.toContain(row.token_hash.toString("hex"));
  });

  it("omits Secure for local HTTP development without changing the other cookie flags", async () => {
    const developmentApp = createApp({
      logger: silentLogger,
      appOrigin,
      database,
      environment: "development",
    });
    const response = await postRegister(developmentApp).send(payload);

    expect(response.status).toBe(201);
    const { attributes } = getSessionCookie(response.headers["set-cookie"]);
    expect(attributes).not.toContain("Secure");
    expect(attributes).toEqual(expect.arrayContaining(["Path=/", "HttpOnly", "SameSite=Lax"]));
  });

  it("returns 409 for an email already stored with different casing", async () => {
    await database.query(
      "INSERT INTO users (email, display_name, password_hash) VALUES ($1, $2, $3)",
      ["Alex@Example.COM", "Existing user", "fixture hash"],
    );
    const response = await postRegister().send(payload);

    expect(response.status).toBe(409);
    expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(problemDetailsSchema.parse(response.body)).toMatchObject({
      type: "https://workspace.dev/problems/conflict",
      status: 409,
    });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await rowCounts()).toEqual({ users: 1, sessions: 0 });
  });

  it("commits exactly one user and session for two concurrent registrations of the same email", async () => {
    const responses = await Promise.all([
      postRegister().send(payload),
      postRegister().send({ ...payload, email: normalizedEmail }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(responses.find(({ status }) => status === 409)?.headers["set-cookie"]).toBeUndefined();
    expect(await rowCounts()).toEqual({ users: 1, sessions: 1 });
  });

  it.each([
    ["missing fields", {}, ["body.displayName", "body.email", "body.password"]],
    ["weak password", { ...payload, password: "short" }, ["body.password"]],
    ["NUL in a display name", { ...payload, displayName: "Al\0ex" }, ["body.displayName"]],
  ])("returns 422 for %s without creating a user or session", async (_label, body, paths) => {
    const response = await postRegister().send(body);

    expect(response.status).toBe(422);
    const problem = problemDetailsSchema.parse(response.body);
    expect(problem.errors?.map(({ path: field }) => field).sort()).toEqual(paths);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await rowCounts()).toEqual({ users: 0, sessions: 0 });
  });

  it("requires the CSRF marker on registration", async () => {
    const response = await request(app).post(path).set("Origin", appOrigin).send(payload);

    expect(response.status).toBe(403);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await rowCounts()).toEqual({ users: 0, sessions: 0 });
  });

  it("rolls back the user when a different unique index rejects the session insert", async () => {
    const existing = await postRegister().send(payload);
    expect(existing.status).toBe(201);
    const { token } = getSessionCookie(existing.headers["set-cookie"]);

    // Force a real PostgreSQL session-token collision without changing the schema.
    const generateToken = vi.spyOn(session, "generateSessionToken").mockReturnValueOnce(token);
    const nextUser = { ...payload, email: "another@example.com" };
    const logs: string[] = [];
    const logger = pino({}, { write: (line) => logs.push(line) });
    const loggedApp = createApp({ logger, appOrigin, database, environment: "test" });
    try {
      const response = await postRegister(loggedApp).send(nextUser);

      expect(response.status).toBe(500);
      expect(problemDetailsSchema.parse(response.body)).toMatchObject({ status: 500 });
      expect(response.headers["set-cookie"]).toBeUndefined();
      expect(await rowCounts()).toEqual({ users: 1, sessions: 1 });
      const output = logs.join("\n");
      expect(output).toContain("SQLSTATE 23505");
      expect(output).not.toContain(token);
      expect(output).not.toContain(session.hashSessionToken(token).toString("hex"));
    } finally {
      generateToken.mockRestore();
    }

    expect((await postRegister().send(nextUser)).status).toBe(201);
    expect(await rowCounts()).toEqual({ users: 2, sessions: 2 });
  });
});
