import argon2, { type HashOptions } from "argon2";

// OWASP's minimum Argon2id profile. memoryCost is measured in KiB.
const hashOptions = {
  type: argon2.argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
} satisfies HashOptions;

// Generated from a discarded random value with the same profile as hashPassword.
// Update this non-account hash whenever the profile changes.
export const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$dYTBJfUKT6MeCbQpjZhJ1A$gZpNFO8f+SIIkfNOA1rgxGZVLxGDKZRoomMiAVwD4PU";

export function hashPassword(password: string): Promise<string> {
  // The library generates a fresh salt and includes it with the parameters in the stored hash.
  return argon2.hash(password, hashOptions);
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  // Verify with the salt and parameters in the stored hash, not the current defaults.
  return argon2.verify(storedHash, password);
}
