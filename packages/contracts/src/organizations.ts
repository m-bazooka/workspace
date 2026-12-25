import { z } from "zod";

export const organizationRoleSchema = z.enum(["owner", "admin", "member"]);

// Names are trimmed. A leading or trailing space is not part of the stored name.
export const organizationNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((value) => !value.includes("\0"), "Organization name must not contain a NUL character.");

// Slugs are lowercase URL segments: letters, digits, and single hyphens between them.
export const organizationSlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits, and single hyphens.");

export const createOrganizationRequestSchema = z.object({
  name: organizationNameSchema,
});

export const renameOrganizationRequestSchema = z.object({
  name: organizationNameSchema,
});

export const organizationMembershipSchema = z.object({
  organizationId: z.uuid(),
  name: organizationNameSchema,
  slug: organizationSlugSchema,
  role: organizationRoleSchema,
});

export const organizationSchema = z.object({
  id: z.uuid(),
  name: organizationNameSchema,
  slug: organizationSlugSchema,
  createdBy: z.uuid(),
  createdAt: z.iso.datetime(),
  role: organizationRoleSchema,
});

export const organizationListItemSchema = organizationSchema.omit({ createdBy: true });

export const organizationListResponseSchema = z.object({
  data: z.array(organizationListItemSchema),
});

export type OrganizationRole = z.infer<typeof organizationRoleSchema>;
export type CreateOrganizationRequest = z.infer<typeof createOrganizationRequestSchema>;
export type RenameOrganizationRequest = z.infer<typeof renameOrganizationRequestSchema>;
export type OrganizationMembership = z.infer<typeof organizationMembershipSchema>;
export type Organization = z.infer<typeof organizationSchema>;
export type OrganizationListItem = z.infer<typeof organizationListItemSchema>;
export type OrganizationListResponse = z.infer<typeof organizationListResponseSchema>;
