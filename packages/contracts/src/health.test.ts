import { describe, expect, it } from "vitest";
import { healthResponseSchema, liveResponseSchema } from "./health.js";

describe("liveResponseSchema", () => {
  it("parses a live process", () => {
    const result = liveResponseSchema.safeParse({ status: "ok" });

    expect(result.success).toBe(true);
  });

  it("rejects a status other than ok", () => {
    const result = liveResponseSchema.safeParse({ status: "error" });

    expect(result.success).toBe(false);
  });
});

describe("healthResponseSchema", () => {
  it("parses a valid ok/up payload and returns equal data", () => {
    const input = { status: "ok", version: "0.0.0", checks: { database: "up" } };
    const result = healthResponseSchema.safeParse(input);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual(input);
    }
  });

  it("parses a valid error/down payload", () => {
    const result = healthResponseSchema.safeParse({
      status: "error",
      version: "0.0.0",
      checks: { database: "down" },
    });

    expect(result.success).toBe(true);
  });

  it("parses an error payload while the database is up", () => {
    const result = healthResponseSchema.safeParse({
      status: "error",
      version: "0.0.0",
      checks: { database: "up" },
    });

    expect(result.success).toBe(true);
  });

  it("fails when version is missing", () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      checks: { database: "up" },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
    }
  });

  it("fails when version is an empty string", () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      version: "",
      checks: { database: "up" },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
    }
  });

  it('fails when status is "fine"', () => {
    const result = healthResponseSchema.safeParse({
      status: "fine",
      version: "0.0.0",
      checks: { database: "up" },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
    }
  });

  it('fails when checks.database is "maybe"', () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      version: "0.0.0",
      checks: { database: "maybe" },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
    }
  });

  it('fails the impossible case: status "ok" with database "down"', () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      version: "0.0.0",
      checks: { database: "down" },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
    }
  });
});
