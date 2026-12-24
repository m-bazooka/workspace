import argon2, { type HashOptions } from "argon2";

// OWASP's minimum Argon2id profile. memoryCost is measured in KiB.
const hashOptions = {
  type: argon2.argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
} satisfies HashOptions;

export function hashPassword(password: string): Promise<string> {
  // The library generates a fresh salt and includes it with the parameters in the stored hash.
  return argon2.hash(password, hashOptions);
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  // Verify with the salt and parameters in the stored hash, not the current defaults.
  return argon2.verify(storedHash, password);
}
