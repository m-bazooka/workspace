import { healthResponseSchema } from "@workspace/contracts";
import pg from "pg";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { createPool } from "../db/pool.js";
import { truncateTestTables } from "../test/database.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

const appOptions = { logger: pino({ level: "silent" }), appOrigin: "https://app.example.com" };
const reachablePool = createPool(testDatabaseUrl);
// Nothing listens on port 1, so connecting fails fast with ECONNREFUSED.
const unreachablePool = new pg.Pool({
  host: "127.0.0.1",
  port: 1,
  user: "nobody",
  password: "nobody",
  database: "nothing",
  connectionTimeoutMillis: 500,
});

beforeAll(async () => {
  await truncateTestTables();
});

afterAll(async () => {
  await Promise.all([reachablePool.end(), unreachablePool.end()]);
});

describe("GET /health/ready", () => {
  it("returns 200 when the database answers", async () => {
    const app = createApp({ ...appOptions, database: reachablePool, version: "1.2.3" });

    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(200);
    const body = healthResponseSchema.parse(response.body);
    expect(body).toEqual({ status: "ok", version: "1.2.3", checks: { database: "up" } });
  });

  it("returns 503 with a valid body when the database is unreachable", async () => {
    const app = createApp({ ...appOptions, database: unreachablePool });

    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(503);
    const body = healthResponseSchema.parse(response.body);
    expect(body.status).toBe("error");
    expect(body.checks.database).toBe("down");
    expect(response.headers["content-type"]).not.toMatch(/problem\+json/);
  });

  it("returns 503 when no pool was provided", async () => {
    const app = createApp(appOptions);

    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(503);
    expect(healthResponseSchema.parse(response.body).checks.database).toBe("down");
  });
});

describe("GET /health/live", () => {
  it("returns 200 without touching the database", async () => {
    const app = createApp({ ...appOptions, database: unreachablePool });

    const response = await request(app).get("/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});
