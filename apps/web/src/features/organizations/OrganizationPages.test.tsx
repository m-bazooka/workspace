import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "@/app/router";
import { createQueryClient } from "@/lib/query-client";

const currentUser = {
  id: "c32bf911-5ed0-4b9b-a218-0f721341d3ab",
  email: "alex@example.test",
  displayName: "Alex",
  createdAt: "2026-01-01T00:00:00.000Z",
  memberships: [],
};
const acme = {
  id: "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61",
  name: "Acme Studio",
  slug: "acme-studio",
  createdBy: currentUser.id,
  createdAt: "2026-01-02T00:00:00.000Z",
  role: "owner" as const,
};
const northwind = {
  id: "7a2b1c0d-4e5f-6789-abcd-ef0123456789",
  name: "Northwind Studio",
  slug: "northwind-studio",
  createdBy: currentUser.id,
  createdAt: "2026-01-03T00:00:00.000Z",
  role: "owner" as const,
};

function problem(status: number) {
  return Response.json(
    { type: "about:blank", title: "Test response", status, detail: "", requestId: "test" },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

function listItem(organization: typeof acme) {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    createdAt: organization.createdAt,
    role: organization.role,
  };
}

function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, user };
}

describe("organization screens", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("sends a signed-out visitor from /orgs/new to /login", async () => {
    fetchMock.mockResolvedValue(problem(401));
    const { router } = renderRoute("/orgs/new");

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("shows an empty switcher and creates an organization", async () => {
    fetchMock.mockImplementation((path, init) => {
      if (path === "/api/v1/auth/me") {
        return Promise.resolve(Response.json(currentUser));
      }
      if (path === "/api/v1/organizations" && init?.method === "POST") {
        return Promise.resolve(Response.json(acme, { status: 201 }));
      }
      if (path === "/api/v1/organizations") {
        return Promise.resolve(Response.json({ data: [] }));
      }
      if (path === `/api/v1/organizations/${acme.id}`) {
        return Promise.resolve(Response.json(acme));
      }
      return Promise.resolve(problem(404));
    });

    const { user, router } = renderRoute("/orgs/new");
    expect(await screen.findByText("No organizations yet.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Organization name"), "  Acme Studio  ");
    await user.click(screen.getByRole("button", { name: "Create organization" }));

    expect(await screen.findByRole("heading", { name: "Acme Studio" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/orgs/${acme.id}`);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/organizations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Acme Studio" }),
      }),
    );
  });

  it("switches the active organization from the URL", async () => {
    fetchMock.mockImplementation((path) => {
      if (path === "/api/v1/auth/me") {
        return Promise.resolve(Response.json(currentUser));
      }
      if (path === "/api/v1/organizations") {
        return Promise.resolve(Response.json({ data: [listItem(acme), listItem(northwind)] }));
      }
      if (path === `/api/v1/organizations/${acme.id}`) {
        return Promise.resolve(Response.json(acme));
      }
      if (path === `/api/v1/organizations/${northwind.id}`) {
        return Promise.resolve(Response.json(northwind));
      }
      return Promise.resolve(problem(404));
    });

    const { user, router } = renderRoute(`/orgs/${acme.id}`);
    expect(await screen.findByRole("heading", { name: "Acme Studio" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Organization"), northwind.id);

    expect(await screen.findByRole("heading", { name: "Northwind Studio" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/orgs/${northwind.id}`);
  });

  it("lets an owner rename the organization", async () => {
    let current = acme;
    fetchMock.mockImplementation((path, init) => {
      if (path === "/api/v1/auth/me") {
        return Promise.resolve(Response.json(currentUser));
      }
      if (path === "/api/v1/organizations") {
        return Promise.resolve(Response.json({ data: [listItem(current)] }));
      }
      if (path === `/api/v1/organizations/${acme.id}` && init?.method === "PATCH") {
        current = { ...acme, name: "Northwind Studio" };
        return Promise.resolve(Response.json(current));
      }
      if (path === `/api/v1/organizations/${acme.id}`) {
        return Promise.resolve(Response.json(current));
      }
      return Promise.resolve(problem(404));
    });

    const { user } = renderRoute(`/orgs/${acme.id}`);
    const name = await screen.findByLabelText("Organization name");
    await user.clear(name);
    await user.type(name, "Northwind Studio");
    await user.click(screen.getByRole("button", { name: "Save name" }));

    expect(await screen.findByRole("heading", { name: "Northwind Studio" })).toBeInTheDocument();
  });

  it("retries a failed organization list", async () => {
    fetchMock.mockImplementation((path) => {
      if (path === "/api/v1/auth/me") {
        return Promise.resolve(Response.json(currentUser));
      }
      if (path === "/api/v1/organizations") {
        return Promise.reject(new TypeError("Failed to fetch"));
      }
      return Promise.resolve(problem(404));
    });

    const { user } = renderRoute("/orgs/new");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load organizations.");

    fetchMock.mockImplementation((path) => {
      if (path === "/api/v1/auth/me") {
        return Promise.resolve(Response.json(currentUser));
      }
      if (path === "/api/v1/organizations") {
        return Promise.resolve(Response.json({ data: [listItem(acme)] }));
      }
      return Promise.resolve(problem(404));
    });
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByLabelText("Organization")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Acme Studio" })).toBeInTheDocument();
  });

  it("keeps an invalid organization name on the create form", async () => {
    fetchMock.mockImplementation((path) => {
      if (path === "/api/v1/auth/me") {
        return Promise.resolve(Response.json(currentUser));
      }
      if (path === "/api/v1/organizations") {
        return Promise.resolve(Response.json({ data: [] }));
      }
      return Promise.resolve(problem(404));
    });

    const { user } = renderRoute("/orgs/new");
    await screen.findByRole("heading", { name: "Create an organization" });
    await user.click(screen.getByRole("button", { name: "Create organization" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByLabelText("Organization name")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock.mock.calls.some((call) => call[1]?.method === "POST")).toBe(false);
  });
});
