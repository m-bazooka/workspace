import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

const password = "test password with 漢字";

describe("password hashing", () => {
  it("creates an Argon2id hash that verifies the original password", async () => {
    const storedHash = await hashPassword(password);

    expect(storedHash.startsWith("$argon2id$")).toBe(true);
    await expect(verifyPassword(password, storedHash)).resolves.toBe(true);
  });

  it("rejects a wrong password", async () => {
    const storedHash = await hashPassword(password);

    await expect(verifyPassword("different test password", storedHash)).resolves.toBe(false);
  });

  it("produces different hashes for the same password and verifies both", async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);

    expect(first).not.toBe(second);
    await expect(verifyPassword(password, first)).resolves.toBe(true);
    await expect(verifyPassword(password, second)).resolves.toBe(true);
  });

  it("treats leading and trailing spaces as part of the password", async () => {
    const spacedPassword = ` ${password} `;
    const storedHash = await hashPassword(spacedPassword);

    await expect(verifyPassword(spacedPassword, storedHash)).resolves.toBe(true);
    await expect(verifyPassword(password, storedHash)).resolves.toBe(false);
  });
});
