import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { CurrentUser, PublicUser } from "@workspace/contracts";
import { getCurrentUser, login, logout, register } from "./api";

export const currentUserQueryKey = ["auth", "current-user"] as const;

// Register and login still return the public user. Seed memberships as empty
// so the current-user cache matches /auth/me; a later /me read fills them in.
function currentUserFromAuth(user: PublicUser): CurrentUser {
  return { ...user, memberships: [] };
}

const authMutationOptions = {
  // Serialize cookie changes from this QueryClient; the response and cache must agree.
  scope: { id: "auth-session" },
  retry: false,
  gcTime: 0,
};

async function updateSession(client: QueryClient, user: CurrentUser | null): Promise<void> {
  // Do not let an old request repopulate the previous session's data.
  await client.cancelQueries();
  const identity = client.getQueryCache().find({ queryKey: currentUserQueryKey, exact: true });
  client.removeQueries({ predicate: (query) => query !== identity });
  // Keep the existing identity query so mounted observers see the new value.
  client.setQueryData(currentUserQueryKey, user);
}

export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserQueryKey,
    queryFn: ({ signal }) => getCurrentUser(signal),
    retry: false,
  });
}

export function useRegister() {
  const client = useQueryClient();
  return useMutation({
    ...authMutationOptions,
    mutationFn: register,
    onSuccess: (user) => updateSession(client, currentUserFromAuth(user)),
  });
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    ...authMutationOptions,
    mutationFn: login,
    onSuccess: (user) => updateSession(client, currentUserFromAuth(user)),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    ...authMutationOptions,
    mutationFn: logout,
    onSuccess: () => updateSession(client, null),
  });
}
