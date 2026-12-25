import {
  currentUserSchema,
  organizationListResponseSchema,
  organizationSchema,
  problemDetailsSchema,
} from "@workspace/contracts";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { createPool } from "../../db/pool.js";
import { truncateTestTables } from "../../test/database.js";
import { readSessionToken } from "../auth/session.js";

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

const password = " a long test password ";

function postAuth(action: "register" | "login") {
  return request(app)
    .post(`/api/v1/auth/${action}`)
    .set("Origin", appOrigin)
    .set("X-Requested-With", "XMLHttpRequest");
}

function postOrganizations(cookie?: string) {
  const pending = request(app)
    .post("/api/v1/organizations")
    .set("Origin", appOrigin)
    .set("X-Requested-With", "XMLHttpRequest");
  return cookie === undefined ? pending : pending.set("Cookie", cookie);
}

function getOrganizations(cookie?: string) {
  const pending = request(app).get("/api/v1/organizations");
  return cookie === undefined ? pending : pending.set("Cookie", cookie);
}

function cookieFrom(header: unknown): string {
  if (!Array.isArray(header) || header.length !== 1 || typeof header[0] !== "string") {
    throw new Error("Expected one Set-Cookie header.");
  }
  const cookie = header[0].split(";")[0];
  if (cookie === undefined || readSessionToken(cookie) === undefined) {
    throw new Error("Expected a valid session cookie.");
  }
  return cookie;
}

async function registerUser(email: string, displayName: string): Promise<string> {
  const response = await postAuth("register").send({ email, displayName, password });
  expect(response.status).toBe(201);
  return cookieFrom(response.headers["set-cookie"]);
}

describe("organization create and list", () => {
  beforeEach(truncateTestTables);
  afterAll(() => database.end());

  it("returns 401 when create or list is unauthenticated", async () => {
    const created = await postOrganizations().send({ name: "Acme Studio" });
    const listed = await getOrganizations();

    for (const response of [created, listed]) {
      expect(response.status).toBe(401);
      expect(problemDetailsSchema.parse(response.body)).toMatchObject({
        type: "https://workspace.dev/problems/unauthorized",
        status: 401,
      });
    }
  });

  it("creates an organization, makes the caller owner, and lists only that caller's organizations", async () => {
    const ownerCookie = await registerUser("owner@example.com", "Owner");
    const otherCookie = await registerUser("other@example.com", "Other");

    const created = await postOrganizations(ownerCookie).send({ name: "  Acme Studio  " });
    expect(created.status).toBe(201);
    expect(created.headers["cache-control"]).toBe("no-store");
    const organization = organizationSchema.parse(created.body);
    expect(organization).toMatchObject({
      name: "Acme Studio",
      slug: "acme-studio",
      role: "owner",
    });
    expect(created.headers["location"]).toBe(`/api/v1/organizations/${organization.id}`);
    expect(created.body).toEqual(organization);

    const membership = await database.query<{ role: string; user_id: string }>(
      `SELECT role, user_id FROM organization_members WHERE organization_id = $1`,
      [organization.id],
    );
    expect(membership.rows).toEqual([{ role: "owner", user_id: organization.createdBy }]);

    const ownerList = await getOrganizations(ownerCookie);
    expect(ownerList.status).toBe(200);
    expect(organizationListResponseSchema.parse(ownerList.body)).toEqual({
      data: [
        {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          createdAt: organization.createdAt,
          role: "owner",
        },
      ],
    });

    const otherList = await getOrganizations(otherCookie);
    expect(otherList.status).toBe(200);
    expect(organizationListResponseSchema.parse(otherList.body)).toEqual({ data: [] });

    const me = await request(app).get("/api/v1/auth/me").set("Cookie", ownerCookie);
    expect(me.status).toBe(200);
    expect(currentUserSchema.parse(me.body).memberships).toEqual([
      {
        organizationId: organization.id,
        name: "Acme Studio",
        slug: "acme-studio",
        role: "owner",
      },
    ]);
  });

  it("allocates a unique slug when two organizations share a name", async () => {
    const cookie = await registerUser("owner@example.com", "Owner");

    const first = organizationSchema.parse(
      (await postOrganizations(cookie).send({ name: "Acme Studio" })).body,
    );
    const secondResponse = await postOrganizations(cookie).send({ name: "Acme Studio" });
    const second = organizationSchema.parse(secondResponse.body);

    expect(secondResponse.status).toBe(201);
    expect(first.slug).toBe("acme-studio");
    expect(second.slug).toBe("acme-studio-2");
  });

  it("rejects an invalid organization name with 422", async () => {
    const cookie = await registerUser("owner@example.com", "Owner");
    const response = await postOrganizations(cookie).send({ name: "   " });

    expect(response.status).toBe(422);
    expect(problemDetailsSchema.parse(response.body).status).toBe(422);
  });
});
