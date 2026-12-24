import request from "supertest";
import { describe, expect, it } from "vitest";
import pino from "pino";
import { createApp } from "./app.js";

const app = createApp({ logger: pino({ level: "silent" }) });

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
