import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import pino from "pino";
import { createApp } from "./app.js";
import { SESSION_COOKIE_NAME, setSessionCookie } from "./modules/auth/session.js";

const appOrigin = "https://app.example.com";
const app = createApp({ logger: pino({ level: "silent" }), appOrigin });

describe("GET /health/live", () => {
  it("returns 200 and does not claim a database check", async () => {
    const response = await request(app).get("/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-request-id"]).toEqual(expect.any(String));
  });
});

describe("unknown routes", () => {
  it.each(["/missing", "/api/v1/missing"])(
    "returns a 404 with the request id for %s",
    async (path) => {
      const response = await request(app).get(path).set("X-Request-Id", "req-123");

      expect(response.status).toBe(404);
      expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
      expect(response.body).toMatchObject({
        type: "https://workspace.dev/problems/not-found",
        title: "Not found",
        status: 404,
        detail: `No route matches GET ${path}.`,
        requestId: "req-123",
      });
      expect(response.headers["x-request-id"]).toBe("req-123");
      expect(response.headers["x-content-type-options"]).toBe("nosniff");
    },
  );
});

describe("invalid JSON", () => {
  it.each(["/health/live", "/api/v1/missing"])(
    "returns a 400 and does not leak a parser message for %s",
    async (path) => {
      const response = await request(app)
        .post(path)
        .set("Origin", appOrigin)
        .set("X-Requested-With", "XMLHttpRequest")
        .set("Content-Type", "application/json")
        .send("{");

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
      expect(response.body).toMatchObject({
        type: "https://workspace.dev/problems/invalid-json",
        status: 400,
      });
      expect(JSON.stringify(response.body)).not.toContain("Unexpected token");
    },
  );
});

describe("CSRF guard on /api/v1", () => {
  it("rejects untrusted writes before parsing their body", async () => {
    const response = await request(app)
      .post("/api/v1/missing")
      .set("Origin", appOrigin)
      .set("Content-Type", "application/json")
      .send("{");

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({
      type: "https://workspace.dev/problems/forbidden",
      status: 403,
    });
  });

  it("passes trusted writes through to routing", async () => {
    const response = await request(app)
      .post("/api/v1/missing")
      .set("Origin", appOrigin)
      .set("X-Requested-With", "XMLHttpRequest")
      .send({});

    expect(response.status).toBe(404);
  });
});

it("redacts incoming and outgoing session cookies from HTTP logs", async () => {
  const lines: string[] = [];
  const logger = pino({}, { write: (line) => lines.push(line) });
  const wrapper = express();
  const incomingToken = "A".repeat(43);
  const outgoingToken = "B".repeat(43);
  wrapper.use((_req, res, next) => {
    setSessionCookie(res, outgoingToken, "development");
    next();
  });
  wrapper.use(createApp({ logger, appOrigin }));

  const response = await request(wrapper)
    .get("/health/live")
    .set("Cookie", `${SESSION_COOKIE_NAME}=${incomingToken}`);

  expect(response.status).toBe(200);
  expect(response.headers["set-cookie"]).toEqual([expect.stringContaining(outgoingToken)]);
  const output = lines.join("\n");
  expect(output).toContain("request completed");
  expect(output).not.toContain(incomingToken);
  expect(output).not.toContain(outgoingToken);
});
