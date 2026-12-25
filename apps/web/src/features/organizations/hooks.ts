import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateOrganizationRequest, RenameOrganizationRequest } from "@workspace/contracts";
import { currentUserQueryKey } from "@/features/auth/hooks";
import { createOrganization, getOrganization, listOrganizations, renameOrganization } from "./api";

export const organizationListQueryKey = ["organizations"] as const;

export function organizationQueryKey(orgId: string) {
  return ["organizations", orgId] as const;
}

export function useOrganizations() {
  return useQuery({
    queryKey: organizationListQueryKey,
    queryFn: ({ signal }) => listOrganizations(signal),
    retry: false,
  });
}

export function useOrganization(orgId: string | undefined) {
  return useQuery({
    queryKey: organizationQueryKey(orgId ?? ""),
    queryFn: ({ signal }) => getOrganization(orgId ?? "", signal),
    enabled: Boolean(orgId),
    retry: false,
  });
}

async function refreshOrganizationQueries(
  client: ReturnType<typeof useQueryClient>,
  orgId?: string,
) {
  await Promise.all([
    client.invalidateQueries({ queryKey: organizationListQueryKey }),
    client.invalidateQueries({ queryKey: currentUserQueryKey }),
    ...(orgId ? [client.invalidateQueries({ queryKey: organizationQueryKey(orgId) })] : []),
  ]);
}

export function useCreateOrganization() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOrganizationRequest) => createOrganization(input),
    onSuccess: (organization) => refreshOrganizationQueries(client, organization.id),
  });
}

export function useRenameOrganization(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: RenameOrganizationRequest) => renameOrganization(orgId, input),
    onSuccess: () => refreshOrganizationQueries(client, orgId),
  });
}
