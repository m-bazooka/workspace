import { problemDetailsSchema } from "@workspace/contracts";
import express from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPool } from "../db/pool.js";
import { createSession } from "../modules/auth/session.repository.js";
import { SESSION_COOKIE_NAME } from "../modules/auth/session.js";
import { truncateTestTables } from "../test/database.js";
import { authenticate } from "./authenticate.js";
import { errorHandler } from "./error-handler.js";
import { requestId } from "./request-id.js";
import { requireOrgMember } from "./require-org-member.js";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not set. Copy .env.example to .env.");
}

const database = createPool(testDatabaseUrl);
const member = {
  id: "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61",
  email: "alex@example.com",
};
const outsider = {
  id: "7a2b1c0d-4e5f-6789-abcd-ef0123456789",
  email: "other@example.com",
};

const app = express();
app.use(requestId);
app.use(pinoHttp({ logger: pino({ level: "silent" }) }));
app.get("/organizations/:orgId", authenticate(database), requireOrgMember(database), (req, res) => {
  res.json(req.membership);
});
app.use(errorHandler);

async function insertUser(id: string, email: string): Promise<void> {
  await database.query(
    `INSERT INTO users (id, email, display_name, password_hash)
     VALUES ($1, $2, $3, $4)`,
    [id, email, "Alex", "test-password-hash"],
  );
}

describe("requireOrgMember", () => {
  let organizationId: string;

  beforeEach(async () => {
    await truncateTestTables();
    await insertUser(member.id, member.email);
    await insertUser(outsider.id, outsider.email);
    const organization = await database.query<{ id: string }>(
      `INSERT INTO organizations (name, slug, created_by)
       VALUES ($1, $2, $3)
       RETURNING id`,
      ["Acme Studio", "acme-studio", member.id],
    );
    const id = organization.rows[0]?.id;
    if (!id) {
      throw new Error("Expected an organization id.");
    }
    organizationId = id;
    await database.query(
      `INSERT INTO organization_members (organization_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [organizationId, member.id],
    );
  });

  afterAll(() => database.end());

  it("loads the membership for a member of the organization", async () => {
    const { token } = await createSession(database, member.id);
    const response = await request(app)
      .get(`/organizations/${organizationId}`)
      .set("Cookie", `${SESSION_COOKIE_NAME}=${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      organizationId,
      name: "Acme Studio",
      slug: "acme-studio",
      role: "owner",
    });
  });

  it("returns the same 404 for a missing organization, a non-member, and a malformed id", async () => {
    const { token: outsiderToken } = await createSession(database, outsider.id);
    const { token: memberToken } = await createSession(database, member.id);
    const missingId = "00000000-0000-4000-8000-000000000001";

    const responses = await Promise.all([
      request(app)
        .get(`/organizations/${organizationId}`)
        .set("Cookie", `${SESSION_COOKIE_NAME}=${outsiderToken}`),
      request(app)
        .get(`/organizations/${missingId}`)
        .set("Cookie", `${SESSION_COOKIE_NAME}=${memberToken}`),
      request(app)
        .get("/organizations/not-a-uuid")
        .set("Cookie", `${SESSION_COOKIE_NAME}=${memberToken}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(problemDetailsSchema.parse(response.body)).toMatchObject({
        type: "https://workspace.dev/problems/not-found",
        status: 404,
        detail: "Organization not found.",
      });
    }
  });

  it("returns 401 when the caller is unauthenticated", async () => {
    const response = await request(app).get(`/organizations/${organizationId}`);
    expect(response.status).toBe(401);
  });
});
