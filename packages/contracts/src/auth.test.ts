import { describe, expect, it } from "vitest";
import {
  currentUserSchema,
  loginRequestSchema,
  publicUserSchema,
  registerRequestSchema,
} from "./auth.js";

const validRegister = {
  email: "alex@example.com",
  displayName: "Alex",
  password: "a".repeat(12),
};

describe("registerRequestSchema", () => {
  it("accepts a valid registration and normalizes the email", () => {
    const result = registerRequestSchema.safeParse({
      email: "  Alex@Example.COM ",
      displayName: "  Alex  ",
      password: "a".repeat(12),
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        email: "alex@example.com",
        displayName: "Alex",
        password: "a".repeat(12),
      });
    }
  });

  it("accepts a password of 128 characters", () => {
    const result = registerRequestSchema.safeParse({
      ...validRegister,
      password: "a".repeat(128),
    });

    expect(result.success).toBe(true);
  });

  it("rejects a password of 11 characters", () => {
    const result = registerRequestSchema.safeParse({
      ...validRegister,
      password: "a".repeat(11),
    });

    expect(result.success).toBe(false);
  });

  it("rejects a password of 129 characters", () => {
    const result = registerRequestSchema.safeParse({
      ...validRegister,
      password: "a".repeat(129),
    });

    expect(result.success).toBe(false);
  });

  it("rejects a display name that is empty after trimming", () => {
    const result = registerRequestSchema.safeParse({
      ...validRegister,
      displayName: "   ",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a display name longer than 100 characters", () => {
    const result = registerRequestSchema.safeParse({
      ...validRegister,
      displayName: "a".repeat(101),
    });

    expect(result.success).toBe(false);
  });

  it("rejects a NUL in a display name before it reaches PostgreSQL", () => {
    const result = registerRequestSchema.safeParse({
      ...validRegister,
      displayName: "Al\0ex",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = registerRequestSchema.safeParse({
      ...validRegister,
      email: "not-an-email",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an email longer than 254 characters", () => {
    const email = `alex@${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(57)}`;
    expect(email).toHaveLength(254);
    expect(registerRequestSchema.safeParse({ ...validRegister, email }).success).toBe(true);
    expect(registerRequestSchema.safeParse({ ...validRegister, email: `${email}d` }).success).toBe(
      false,
    );
  });
});

describe("loginRequestSchema", () => {
  it("accepts a normalized email and a password within the length limits", () => {
    const result = loginRequestSchema.safeParse({
      email: " Alex@Example.COM ",
      password: "a".repeat(12),
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("alex@example.com");
    }
  });

  it("rejects a password shorter than 12 characters", () => {
    const result = loginRequestSchema.safeParse({
      email: "alex@example.com",
      password: "a".repeat(11),
    });

    expect(result.success).toBe(false);
  });
});

describe("publicUserSchema", () => {
  const publicUser = {
    id: "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61",
    email: "alex@example.com",
    displayName: "Alex",
    createdAt: "2026-12-24T11:00:00.000Z",
  };

  it("accepts the public user fields", () => {
    const result = publicUserSchema.safeParse(publicUser);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual(publicUser);
    }
  });

  it("drops a password hash instead of returning it", () => {
    const result = publicUserSchema.safeParse({
      ...publicUser,
      passwordHash: "secret-hash",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual(publicUser);
      expect(result.data).not.toHaveProperty("passwordHash");
    }
  });
});

describe("currentUserSchema", () => {
  const publicUser = {
    id: "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61",
    email: "alex@example.com",
    displayName: "Alex",
    createdAt: "2026-12-24T11:00:00.000Z",
  };

  it("accepts the public user with an empty membership list", () => {
    const result = currentUserSchema.safeParse({ ...publicUser, memberships: [] });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.memberships).toEqual([]);
    }
  });

  it("accepts memberships for the organization switcher", () => {
    const membership = {
      organizationId: "7a2b1c0d-4e5f-6789-abcd-ef0123456789",
      name: "Acme Studio",
      slug: "acme-studio",
      role: "owner",
    };
    const result = currentUserSchema.safeParse({ ...publicUser, memberships: [membership] });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.memberships).toEqual([membership]);
    }
  });

  it("rejects a current-user payload that omits memberships", () => {
    expect(currentUserSchema.safeParse(publicUser).success).toBe(false);
  });
});
