import { z } from "zod";
import { organizationMembershipSchema } from "./organizations.js";

// Trim and lowercase before the email check so " Alex@Example.com " is stored
// and compared as "alex@example.com". The database unique index uses lower(email).
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const displayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((value) => !value.includes("\0"), "Display name must not contain a NUL character.");

// Passwords are not trimmed. A leading or trailing space can be part of the secret.
export const passwordSchema = z.string().min(12).max(128);

export const registerRequestSchema = z.object({
  email: emailSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
});

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

// The public user is what register and login return.
// passwordHash is absent, and z.object strips unknown keys, so a hash cannot
// pass through this schema into a response the web app reads.
export const publicUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  displayName: displayNameSchema,
  createdAt: z.iso.datetime(),
});

// /auth/me returns the public user plus the caller's memberships.
// Register and login still return publicUserSchema only.
export const currentUserSchema = publicUserSchema.extend({
  memberships: z.array(organizationMembershipSchema),
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;
export type CurrentUser = z.infer<typeof currentUserSchema>;
