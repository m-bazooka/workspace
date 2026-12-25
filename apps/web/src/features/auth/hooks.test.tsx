import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { currentUserQueryKey, useCurrentUser, useLogin, useLogout, useRegister } from "./hooks";

const publicUser = {
  id: "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61",
  email: "alex@example.com",
  displayName: "Alex",
  createdAt: "2026-12-25T13:00:00.000Z",
};
const user = { ...publicUser, memberships: [] };
const credentials = { email: publicUser.email, password: "fixture password" };
const privateQueryKey = ["projects"] as const;
const fetchMock = vi.fn<typeof fetch>();
let client: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

function deferredResponse() {
  let resolveResponse: ((response: Response) => void) | undefined;
  const promise = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });
  return {
    promise,
    resolve(response: Response) {
      if (!resolveResponse) throw new Error("Missing response resolver.");
      resolveResponse(response);
    },
  };
}

beforeEach(() => {
  client = createQueryClient();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  client.clear();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("current user", () => {
  it("loads the current user from the server with an abort signal", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ ...user, passwordHash: "unexpected" }));
    const { result } = renderHook(useCurrentUser, { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(user));
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe("/api/v1/auth/me");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("treats a 401 as signed out, without retrying", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    const { result } = renderHook(useCurrentUser, { wrapper });

    await waitFor(() => expect(result.current.data).toBeNull());
    expect(result.current.isSuccess).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["server failure", () => new Response(null, { status: 503 })],
    ["invalid public user", () => Response.json({ email: user.email })],
  ] as const)("keeps %s distinct from being signed out", async (_label, response) => {
    fetchMock.mockResolvedValueOnce(response());
    const { result } = renderHook(useCurrentUser, { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("auth mutations", () => {
  it("seeds the current user after registration", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(publicUser, { status: 201 }));
    const { result } = renderHook(useRegister, { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ ...credentials, displayName: publicUser.displayName });
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/register");
    expect(client.getQueryData(currentUserQueryKey)).toEqual(user);
  });

  it("replaces previous-session data and updates a mounted identity query after login", async () => {
    client.setQueryData(privateQueryKey, ["previous account"]);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    fetchMock.mockResolvedValueOnce(Response.json(publicUser));
    const { result } = renderHook(() => ({ me: useCurrentUser(), login: useLogin() }), { wrapper });
    await waitFor(() => expect(result.current.me.data).toBeNull());

    await act(async () => {
      await result.current.login.mutateAsync(credentials);
    });

    await waitFor(() => expect(result.current.me.data).toEqual(user));
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/auth/login");
    expect(client.getQueryData(privateQueryKey)).toBeUndefined();
  });

  it("cancels a pending user read, clears prior-session data, and leaves mounted observers signed out", async () => {
    const pending = deferredResponse();
    fetchMock.mockReturnValueOnce(pending.promise);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    client.setQueryData(privateQueryKey, ["private"]);
    const { result } = renderHook(() => ({ me: useCurrentUser(), logout: useLogout() }), {
      wrapper,
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.logout.mutateAsync();
      pending.resolve(Response.json(user));
    });

    await waitFor(() => expect(result.current.me.data).toBeNull());
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/auth/logout");
    expect(client.getQueryData(privateQueryKey)).toBeUndefined();
  });

  it("waits for login to finish before sending a queued logout", async () => {
    const pendingLogin = deferredResponse();
    fetchMock.mockReturnValueOnce(pendingLogin.promise);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { result } = renderHook(() => ({ login: useLogin(), logout: useLogout() }), { wrapper });
    const tasks: Promise<unknown>[] = [];

    act(() => {
      tasks.push(
        result.current.login.mutateAsync(credentials),
        result.current.logout.mutateAsync(),
      );
    });
    await waitFor(() => expect(result.current.logout.isPaused).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/login");

    await act(async () => {
      pendingLogin.resolve(Response.json(publicUser));
      await Promise.all(tasks);
    });

    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/auth/logout");
    expect(client.getQueryData(currentUserQueryKey)).toBeNull();
  });

  it("retains session data when logout fails so the user can retry", async () => {
    client.setQueryData(currentUserQueryKey, user);
    client.setQueryData(privateQueryKey, ["private"]);
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const { result } = renderHook(useLogout, { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toMatchObject({ kind: "network" });
    });

    expect(client.getQueryData(currentUserQueryKey)).toEqual(user);
    expect(client.getQueryData(privateQueryKey)).toEqual(["private"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
