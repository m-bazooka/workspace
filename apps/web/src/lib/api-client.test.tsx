import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiGet, apiPatch, apiPost } from "./api-client";

const fetchMock = vi.fn<typeof fetch>();
const validationProblem = {
  type: "https://workspace.dev/problems/validation-error",
  title: "Validation failed",
  status: 422,
  detail: "One or more request fields are invalid.",
  requestId: "test-request",
  errors: [{ path: "body.email", message: "Invalid email address" }],
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("API client", () => {
  it("passes the abort signal and same-origin credentials on a GET without a CSRF marker", async () => {
    const { signal } = new AbortController();
    fetchMock.mockResolvedValueOnce(Response.json({ status: "ok" }));

    await expect(apiGet("/health/ready", signal)).resolves.toEqual({ status: "ok" });
    expect(fetchMock).toHaveBeenCalledWith("/health/ready", {
      credentials: "same-origin",
      signal,
      headers: { Accept: "application/json, application/problem+json" },
    });
  });

  it("sends a JSON POST with the CSRF marker", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ id: "fixture-user" }, { status: 201 }));

    await expect(apiPost("/api/v1/auth/register", { email: "alex@example.com" })).resolves.toEqual({
      id: "fixture-user",
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/auth/register", {
      credentials: "same-origin",
      method: "POST",
      body: '{"email":"alex@example.com"}',
      headers: {
        Accept: "application/json, application/problem+json",
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
    });
  });

  it("sends a JSON PATCH with the CSRF marker", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ name: "Northwind Studio" }));

    await expect(
      apiPatch("/api/v1/organizations/org-1", { name: "Northwind Studio" }),
    ).resolves.toEqual({
      name: "Northwind Studio",
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/organizations/org-1", {
      credentials: "same-origin",
      method: "PATCH",
      body: '{"name":"Northwind Studio"}',
      headers: {
        Accept: "application/json, application/problem+json",
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
    });
  });

  it("handles an empty 204 without sending a JSON body or reading one", async () => {
    const response = new Response(null, { status: 204 });
    const parse = vi.spyOn(response, "json");
    fetchMock.mockResolvedValueOnce(response);

    await expect(apiPost("/api/v1/auth/logout")).resolves.toBeUndefined();
    expect(parse).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/auth/logout", {
      credentials: "same-origin",
      method: "POST",
      headers: {
        Accept: "application/json, application/problem+json",
        "X-Requested-With": "XMLHttpRequest",
      },
    });
  });

  it("exposes validated Problem Details and retains the original JSON body", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(validationProblem, { status: 422 }));

    await expect(apiPost("/api/v1/auth/login", {})).rejects.toMatchObject({
      name: "ApiError",
      kind: "http",
      status: 422,
      body: validationProblem,
      problem: validationProblem,
    });
  });

  it("keeps the HTTP status when the server does not return a matching problem document", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(validationProblem, { status: 503 }));
    fetchMock.mockResolvedValueOnce(new Response("<h1>Bad gateway</h1>", { status: 502 }));

    await expect(apiGet("/health/ready")).rejects.toMatchObject({
      kind: "http",
      status: 503,
      problem: undefined,
      body: validationProblem,
    });
    await expect(apiGet("/health/ready")).rejects.toMatchObject({
      kind: "http",
      status: 502,
      problem: undefined,
    });
  });

  it("distinguishes invalid successful JSON, network failures, and cancellation", async () => {
    const controller = new AbortController();
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    fetchMock.mockImplementationOnce(async () => {
      controller.abort();
      await Promise.resolve();
      controller.signal.throwIfAborted();
      throw new Error("Expected an aborted fetch");
    });

    await expect(apiGet("/health/ready")).rejects.toMatchObject({
      kind: "invalid-json",
      status: 200,
    });
    await expect(apiGet("/health/ready")).rejects.toMatchObject({ kind: "network", status: null });
    await expect(apiGet("/health/ready", controller.signal)).rejects.toBe(controller.signal.reason);
  });
});
