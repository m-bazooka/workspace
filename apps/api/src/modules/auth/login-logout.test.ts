import { currentUserSchema, problemDetailsSchema, publicUserSchema } from "@workspace/contracts";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { createPool } from "../../db/pool.js";
import { truncateTestTables } from "../../test/database.js";
import * as passwords from "./password.js";
import { findActiveSession } from "./session.repository.js";
import * as session from "./session.js";
import { hashSessionToken, readSessionToken, SESSION_COOKIE_NAME } from "./session.js";

const databaseUrl = process.env["TEST_DATABASE_URL"];
if (!databaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

const database = createPool(databaseUrl);
const appOrigin = "https://app.example.com";
const app = createApp({
  logger: pino({ level: "silent" }),
  appOrigin,
  database,
  environment: "test",
});

const email = "Alex@Example.COM";
const password = " a long test password ";
let storedHash: string;

function postAuth(action: "login" | "logout") {
  return request(app)
    .post(`/api/v1/auth/${action}`)
    .set("Origin", appOrigin)
    .set("X-Requested-With", "XMLHttpRequest");
}

function cookieHeader(header: unknown): string {
  if (!Array.isArray(header) || header.length !== 1 || typeof header[0] !== "string") {
    throw new Error("Expected one Set-Cookie header.");
  }
  return header[0];
}

async function loginCookie(previousCookie?: string): Promise<string> {
  const pending = postAuth("login");
  if (previousCookie !== undefined) {
    pending.set("Cookie", previousCookie);
  }
  const response = await pending.send({ email, password });
  expect(response.status).toBe(200);
  const cookie = cookieHeader(response.headers["set-cookie"]).split(";")[0];
  if (cookie === undefined || readSessionToken(cookie) === undefined) {
    throw new Error("Expected a valid session cookie.");
  }
  return cookie;
}

function getCurrentUser(cookie?: string) {
  const pending = request(app).get("/api/v1/auth/me");
  return cookie === undefined ? pending : pending.set("Cookie", cookie);
}

describe("session auth endpoints", () => {
  beforeAll(async () => {
    storedHash = await passwords.hashPassword(password);
  });
  beforeEach(async () => {
    await truncateTestTables();
    await database.query(
      "INSERT INTO users (email, display_name, password_hash) VALUES ($1, $2, $3)",
      [email, "Alex", storedHash],
    );
  });
  afterAll(() => database.end());

  it("returns the current user and memberships without write headers and never caches the response", async () => {
    const cookie = await loginCookie();
    const response = await getCurrentUser(cookie);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const user = currentUserSchema.parse(response.body);
    expect(user).toMatchObject({ email, displayName: "Alex", memberships: [] });
    expect(response.body).toEqual(user);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("returns a non-cacheable 401 Problem Details when no cookie is sent", async () => {
    const response = await getCurrentUser().set("X-Request-Id", "missing-session");

    expect(response.status).toBe(401);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(problemDetailsSchema.parse(response.body)).toMatchObject({
      type: "https://workspace.dev/problems/unauthorized",
      status: 401,
      requestId: "missing-session",
    });
  });

  it("finds a mixed-case stored email, issues a secure cookie, and returns only public fields", async () => {
    const response = await postAuth("login").send({ email: ` ${email.toLowerCase()} `, password });

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const user = publicUserSchema.parse(response.body);
    expect(user).toMatchObject({ email, displayName: "Alex" });
    expect(response.body).toEqual(user);

    const [pair, ...attributes] = cookieHeader(response.headers["set-cookie"]).split("; ");
    const token = readSessionToken(pair);
    if (token === undefined) throw new Error("Expected a valid session token.");
    expect(attributes).toEqual(
      expect.arrayContaining(["Path=/", "HttpOnly", "Secure", "SameSite=Lax"]),
    );
    expect((await findActiveSession(database, hashSessionToken(token)))?.user).toEqual(user);
  });

  it("does one password verification and returns identical 401s for both failed credential paths", async () => {
    const verify = vi.spyOn(passwords, "verifyPassword");
    try {
      const wrongPassword = password.trim();
      const wrong = await postAuth("login")
        .set("X-Request-Id", "login-test")
        .send({ email, password: wrongPassword });
      const unknown = await postAuth("login")
        .set("X-Request-Id", "login-test")
        .send({ email: "unknown@example.com", password: wrongPassword });

      expect(verify.mock.calls).toEqual([
        [wrongPassword, storedHash],
        [wrongPassword, passwords.DUMMY_PASSWORD_HASH],
      ]);
      expect(passwords.DUMMY_PASSWORD_HASH.split("$").slice(1, 4)).toEqual(
        storedHash.split("$").slice(1, 4),
      );
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.text).toBe(unknown.text);
      expect(problemDetailsSchema.parse(wrong.body).detail).toBe("Invalid email or password.");
      expect(wrong.headers["set-cookie"]).toBeUndefined();
      expect(unknown.headers["set-cookie"]).toBeUndefined();
      const { rowCount } = await database.query("SELECT id FROM sessions");
      expect(rowCount).toBe(0);
    } finally {
      verify.mockRestore();
    }
  });

  it("rotates the presented session but leaves a separately issued session valid", async () => {
    const first = await loginCookie();
    const otherDevice = await loginCookie();
    const replacement = await loginCookie(first);

    expect(new Set([first, otherDevice, replacement]).size).toBe(3);
    expect((await getCurrentUser(first)).status).toBe(401);
    expect((await getCurrentUser(replacement)).status).toBe(200);
    expect((await getCurrentUser(otherDevice)).status).toBe(200);
  });

  it("does not revoke the current session on a failed login", async () => {
    const cookie = await loginCookie();
    const response = await postAuth("login")
      .set("Cookie", cookie)
      .send({ email, password: password.trim() });

    expect(response.status).toBe(401);
    expect((await getCurrentUser(cookie)).status).toBe(200);
  });

  it("keeps the previous session when PostgreSQL rejects its replacement", async () => {
    const cookie = await loginCookie();
    const token = readSessionToken(cookie);
    if (token === undefined) throw new Error("Expected a valid session token.");
    const generator = vi.spyOn(session, "generateSessionToken").mockReturnValueOnce(token);

    try {
      const response = await postAuth("login").set("Cookie", cookie).send({ email, password });

      expect(response.status).toBe(500);
      expect(response.headers["set-cookie"]).toBeUndefined();
      expect((await getCurrentUser(cookie)).status).toBe(200);
    } finally {
      generator.mockRestore();
    }

    const retry = await loginCookie(cookie);
    expect((await getCurrentUser(retry)).status).toBe(200);
    expect((await getCurrentUser(cookie)).status).toBe(401);
  });

  it("revokes the server-side session, clears the cookie, and permits logout retries", async () => {
    const cookie = await loginCookie();
    const otherDevice = await loginCookie();
    const response = await postAuth("logout").set("Cookie", cookie);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(cookieHeader(response.headers["set-cookie"]).split("; ")).toEqual(
      expect.arrayContaining([
        `${SESSION_COOKIE_NAME}=`,
        "Path=/",
        "Secure",
        "HttpOnly",
        "SameSite=Lax",
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      ]),
    );
    const token = readSessionToken(cookie);
    if (token === undefined) throw new Error("Expected a valid session token.");
    const { rowCount } = await database.query("SELECT id FROM sessions WHERE token_hash = $1", [
      hashSessionToken(token),
    ]);
    expect(rowCount).toBe(0);
    const revoked = await getCurrentUser(cookie);
    expect(revoked.status).toBe(401);
    expect(revoked.headers["cache-control"]).toBe("no-store");
    expect((await getCurrentUser(otherDevice)).status).toBe(200);
    expect((await postAuth("logout").set("Cookie", cookie)).status).toBe(204);
    expect((await postAuth("logout")).status).toBe(204);
  });

  it("validates login input and requires the CSRF marker on both writes", async () => {
    const invalid = await postAuth("login").send({ email: "not-an-email", password: "short" });
    expect(invalid.status).toBe(422);
    expect(
      problemDetailsSchema
        .parse(invalid.body)
        .errors?.map(({ path }) => path)
        .sort(),
    ).toEqual(["body.email", "body.password"]);

    const cookie = await loginCookie();
    for (const action of ["login", "logout"]) {
      const response = await request(app)
        .post(`/api/v1/auth/${action}`)
        .set("Origin", appOrigin)
        .set("Cookie", cookie)
        .send({ email, password });
      expect(response.status).toBe(403);
      expect(response.headers["set-cookie"]).toBeUndefined();
    }
    expect((await getCurrentUser(cookie)).status).toBe(200);
  });

  it("rate-limits login before password verification and includes a retry hint", async () => {
    const isolatedApp = createApp({
      logger: pino({ level: "silent" }),
      appOrigin,
      database,
      environment: "test",
    });
    const send = (body: object) =>
      request(isolatedApp)
        .post("/api/v1/auth/login")
        .set("Origin", appOrigin)
        .set("X-Requested-With", "XMLHttpRequest")
        .send(body);

    const requests = await Promise.all(Array.from({ length: 20 }, () => send({ email })));
    expect(requests.map(({ status }) => status)).toEqual(Array<number>(20).fill(422));

    const verify = vi.spyOn(passwords, "verifyPassword");
    try {
      const response = await send({ email, password });

      expect(response.status).toBe(429);
      expect(response.headers["retry-after"]).toMatch(/^[1-9]\d*$/);
      expect(response.headers["cache-control"]).toBe("no-store");
      expect(problemDetailsSchema.parse(response.body).type).toBe(
        "https://workspace.dev/problems/rate-limited",
      );
      expect(verify).not.toHaveBeenCalled();
    } finally {
      verify.mockRestore();
    }
  });
});
