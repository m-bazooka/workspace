import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { StatusPage } from "./StatusPage";

const readyBody = { status: "ok", version: "1.2.3", checks: { database: "up" } };
const notReadyBody = { status: "error", version: "1.2.3", checks: { database: "down" } };

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderPage() {
  // A fresh client per test so cached results never leak between tests.
  const client = createQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <StatusPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("StatusPage", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("shows the loading state while the request is pending", () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));

    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "WorkSpace" })).toBeInTheDocument();
    expect(screen.getByText("Checking the API…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("shows the ready state, the database and the version on a 200", async () => {
    fetchMock.mockResolvedValue(jsonResponse(readyBody, 200));

    renderPage();

    expect(await screen.findByText("API is ready")).toBeInTheDocument();
    expect(screen.getByText("Database is up")).toBeInTheDocument();
    expect(screen.getByText(/1\.2\.3/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/health/ready");
  });

  it("shows the error state when the request fails, and Try again requests again", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fetchMock.mockResolvedValueOnce(jsonResponse(readyBody, 200));

    renderPage();

    expect(await screen.findByText("API is not ready")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("API is ready")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("API is not ready")).not.toBeInTheDocument();
  });

  it("treats a 503 with a valid health body as an error", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(notReadyBody, 503));

    renderPage();

    expect(await screen.findByText("API is not ready")).toBeInTheDocument();
    expect(screen.queryByText("API is ready")).not.toBeInTheDocument();
    expect(screen.queryByText("Database is up")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("API is not ready")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("treats a 200 body that does not match the schema as an error", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "ok" }, 200));

    renderPage();

    expect(await screen.findByText("API is not ready")).toBeInTheDocument();
  });
});
