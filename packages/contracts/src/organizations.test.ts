import { describe, expect, it } from "vitest";
import {
  createOrganizationRequestSchema,
  organizationListResponseSchema,
  organizationMembershipSchema,
  organizationSchema,
  organizationSlugSchema,
  renameOrganizationRequestSchema,
} from "./organizations.js";

const organizationId = "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61";
const createdBy = "7a2b1c0d-4e5f-6789-abcd-ef0123456789";

describe("createOrganizationRequestSchema", () => {
  it("accepts a name and trims surrounding space", () => {
    const result = createOrganizationRequestSchema.safeParse({ name: "  Acme Studio  " });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ name: "Acme Studio" });
    }
  });

  it("rejects a name that is empty after trimming", () => {
    expect(createOrganizationRequestSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects a name longer than 100 characters", () => {
    expect(createOrganizationRequestSchema.safeParse({ name: "a".repeat(101) }).success).toBe(
      false,
    );
  });

  it("rejects a NUL in a name before it reaches PostgreSQL", () => {
    expect(createOrganizationRequestSchema.safeParse({ name: "Acme\0Studio" }).success).toBe(false);
  });
});

describe("renameOrganizationRequestSchema", () => {
  it("uses the same name rules as create", () => {
    expect(renameOrganizationRequestSchema.safeParse({ name: "Globex Labs" }).success).toBe(true);
    expect(renameOrganizationRequestSchema.safeParse({ name: "" }).success).toBe(false);
  });
});

describe("organizationSlugSchema", () => {
  it("accepts lowercase URL segments", () => {
    expect(organizationSlugSchema.safeParse("acme-studio").success).toBe(true);
  });

  it("rejects uppercase letters, spaces, and repeated hyphens", () => {
    expect(organizationSlugSchema.safeParse("Acme-Studio").success).toBe(false);
    expect(organizationSlugSchema.safeParse("acme studio").success).toBe(false);
    expect(organizationSlugSchema.safeParse("acme--studio").success).toBe(false);
  });
});

describe("organization responses", () => {
  const organization = {
    id: organizationId,
    name: "Acme Studio",
    slug: "acme-studio",
    createdBy,
    createdAt: "2026-12-25T12:00:00.000Z",
    role: "owner",
  };

  it("accepts a full organization and drops unknown fields", () => {
    const result = organizationSchema.safeParse({ ...organization, secret: "nope" });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual(organization);
      expect(result.data).not.toHaveProperty("secret");
    }
  });

  it("rejects an unknown role", () => {
    expect(organizationSchema.safeParse({ ...organization, role: "guest" }).success).toBe(false);
  });

  it("accepts a membership used by the current-user response", () => {
    const membership = {
      organizationId,
      name: "Acme Studio",
      slug: "acme-studio",
      role: "admin",
    };

    expect(organizationMembershipSchema.safeParse(membership).success).toBe(true);
  });

  it("accepts a list of organizations the caller belongs to", () => {
    const result = organizationListResponseSchema.safeParse({
      data: [
        {
          id: organizationId,
          name: "Acme Studio",
          slug: "acme-studio",
          createdAt: "2026-12-25T12:00:00.000Z",
          role: "owner",
        },
      ],
    });

    expect(result.success).toBe(true);
  });
});
