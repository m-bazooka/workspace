import {
  createOrganizationRequestSchema,
  organizationListResponseSchema,
  organizationSchema,
  renameOrganizationRequestSchema,
  type CreateOrganizationRequest,
  type Organization,
  type OrganizationListItem,
  type RenameOrganizationRequest,
} from "@workspace/contracts";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";

const organizationsPath = "/api/v1/organizations";

export async function listOrganizations(signal?: AbortSignal): Promise<OrganizationListItem[]> {
  return organizationListResponseSchema.parse(await apiGet(organizationsPath, signal)).data;
}

export async function createOrganization(input: CreateOrganizationRequest): Promise<Organization> {
  return organizationSchema.parse(
    await apiPost(organizationsPath, createOrganizationRequestSchema.parse(input)),
  );
}

export async function getOrganization(orgId: string, signal?: AbortSignal): Promise<Organization> {
  return organizationSchema.parse(await apiGet(`${organizationsPath}/${orgId}`, signal));
}

export async function renameOrganization(
  orgId: string,
  input: RenameOrganizationRequest,
): Promise<Organization> {
  return organizationSchema.parse(
    await apiPatch(`${organizationsPath}/${orgId}`, renameOrganizationRequestSchema.parse(input)),
  );
}
