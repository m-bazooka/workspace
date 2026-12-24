import { problemDetailsSchema } from "@workspace/contracts";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { csrf } from "./csrf.js";
import { errorHandler } from "./error-handler.js";
import { requestId } from "./request-id.js";

const appOrigin = "https://app.example.com";
const app = express();
app.use(requestId);
app.use(csrf(appOrigin));
app.all("/example", (_req, res) => {
  res.sendStatus(204);
});
app.use(errorHandler);

describe("CSRF protection", () => {
  it.each(["post", "put", "patch", "delete"] as const)(
    "requires both headers for %s",
    async (method) => {
      const missingMarker = await request(app)[method]("/example").set("Origin", appOrigin);
      const missingOrigin = await request(app)
        [method]("/example")
        .set("X-Requested-With", "XMLHttpRequest");
      const allowed = await request(app)
        [method]("/example")
        .set("Origin", appOrigin)
        .set("X-Requested-With", "XMLHttpRequest");

      expect(missingMarker.status).toBe(403);
      expect(missingOrigin.status).toBe(403);
      expect(allowed.status).toBe(204);
    },
  );

  it.each([
    "https://other.example.com",
    "http://app.example.com",
    "https://app.example.com:8443",
    "null",
  ])("returns the same 403 Problem Details for origin %s", async (origin) => {
    const response = await request(app)
      .post("/example")
      .set("X-Request-Id", "csrf-check")
      .set("Origin", origin)
      .set("X-Requested-With", "XMLHttpRequest");

    expect(response.status).toBe(403);
    expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(problemDetailsSchema.parse(response.body)).toEqual({
      type: "https://workspace.dev/problems/forbidden",
      title: "Forbidden",
      status: 403,
      detail: "The request did not pass the CSRF check.",
      requestId: "csrf-check",
    });
  });

  it("rejects a marker other than XMLHttpRequest", async () => {
    const response = await request(app)
      .post("/example")
      .set("Origin", appOrigin)
      .set("X-Requested-With", "other");

    expect(response.status).toBe(403);
  });

  it.each(["get", "head", "options"] as const)("leaves %s requests unblocked", async (method) => {
    const response = await request(app)[method]("/example");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
