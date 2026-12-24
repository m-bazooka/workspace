import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  clearSessionCookie,
  generateSessionToken,
  readSessionToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from "./session.js";

const token = generateSessionToken();
const cookie = `${SESSION_COOKIE_NAME}=${token}`;

describe("session tokens", () => {
  it("generates distinct base64url tokens containing 32 bytes", () => {
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(generateSessionToken()).not.toBe(token);
  });

  it("reads only the session cookie from a mixed header", () => {
    expect(readSessionToken(`theme=dark; ${cookie}; locale=en`)).toBe(token);
    expect(readSessionToken(`other_${cookie}`)).toBeUndefined();
  });

  it("rejects missing, malformed, or duplicate session cookies", () => {
    for (const header of [
      undefined,
      "",
      `${SESSION_COOKIE_NAME}=invalid`,
      `${cookie}; ${cookie}`,
    ]) {
      expect(readSessionToken(header)).toBeUndefined();
    }
  });
});

describe("session cookie attributes", () => {
  const app = express();
  app.post("/production", (_req, res) => {
    setSessionCookie(res, token, "production");
    res.sendStatus(204);
  });
  app.post("/development", (_req, res) => {
    setSessionCookie(res, token, "development");
    res.sendStatus(204);
  });
  app.delete("/production", (_req, res) => {
    clearSessionCookie(res, "production");
    res.sendStatus(204);
  });

  function attributes(header: unknown): string[] {
    if (!Array.isArray(header) || typeof header[0] !== "string") {
      throw new Error("Expected a Set-Cookie header.");
    }
    return header[0].split("; ");
  }

  it("sets a host-only production cookie with a 30-day max age", async () => {
    const response = await request(app).post("/production");
    const fields = attributes(response.headers["set-cookie"]);

    expect(fields[0]).toBe(cookie);
    expect(fields).toEqual(
      expect.arrayContaining(["Max-Age=2592000", "Path=/", "HttpOnly", "Secure", "SameSite=Lax"]),
    );
    expect(fields.some((field) => /^domain=/i.test(field))).toBe(false);
  });

  it("allows the cookie over local development HTTP", async () => {
    const response = await request(app).post("/development");
    const fields = attributes(response.headers["set-cookie"]);

    expect(fields).toContain("HttpOnly");
    expect(fields).not.toContain("Secure");
  });

  it("clears the same cookie scope with an expired date", async () => {
    const response = await request(app).delete("/production");
    const fields = attributes(response.headers["set-cookie"]);

    expect(fields[0]).toBe(`${SESSION_COOKIE_NAME}=`);
    expect(fields).toEqual(
      expect.arrayContaining([
        "Path=/",
        "HttpOnly",
        "Secure",
        "SameSite=Lax",
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      ]),
    );
    expect(fields.some((field) => /^domain=/i.test(field))).toBe(false);
  });
});
