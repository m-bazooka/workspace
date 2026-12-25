import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "@/app/router";
import { createQueryClient } from "@/lib/query-client";

const authPath = "/api/v1/auth";
const account = {
  id: "c32bf911-5ed0-4b9b-a218-0f721341d3ab",
  email: "alex@example.test",
  displayName: "Alex",
  createdAt: "2026-01-01T00:00:00.000Z",
};
const currentUser = { ...account, memberships: [] };

function authResponse(path: unknown, registerStatus = 200) {
  if (path === `${authPath}/register`) {
    return Response.json(account, { status: registerStatus });
  }
  if (path === `${authPath}/me`) {
    return Response.json(currentUser);
  }
  return Response.json(account);
}
const password = " a-long-password ";

function problem(status: number, errors?: { path: string; message: string }[]) {
  return Response.json(
    { type: "about:blank", title: "Test response", status, detail: "", requestId: "test", errors },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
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

async function fillCredentials(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Email"), "Alex@Example.Test");
  await user.type(screen.getByLabelText("Password"), password);
}

describe("auth screens", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("keeps an invalid registration local, describes each error, and focuses the first field", async () => {
    const { user } = renderRoute("/register");
    const name = screen.getByLabelText("Display name");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findAllByRole("alert")).toHaveLength(3);
    expect(name).toHaveFocus();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription(screen.getAllByRole("alert")[0]?.textContent);
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
      /Use 12 to 128 characters/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("registers with normalized values, preserves the password, and opens the account page", async () => {
    fetchMock.mockImplementation((path) => Promise.resolve(authResponse(path, 201)));
    const { user, router } = renderRoute("/register");
    await user.type(screen.getByLabelText("Display name"), " Alex ");
    await fillCredentials(user);
    await user.keyboard("{Enter}");

    expect(await screen.findByText(account.displayName)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/account");
    expect(fetchMock).toHaveBeenCalledWith(
      `${authPath}/register`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: account.email, displayName: account.displayName, password }),
      }),
    );
  });

  it("maps a 422 to the matching field and focuses it", async () => {
    fetchMock.mockResolvedValue(
      problem(422, [
        { path: "body.email", message: "Use a different email." },
        { path: "body.unknown", message: "Unknown field." },
      ]),
    );
    const { user } = renderRoute("/register");
    await user.type(screen.getByLabelText("Display name"), account.displayName);
    await fillCredentials(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Use a different email.");
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Use a different email.");
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });

  it("shows one form message for a duplicate registration", async () => {
    fetchMock.mockResolvedValue(problem(409));
    const { user } = renderRoute("/register");
    await user.type(screen.getByLabelText("Display name"), account.displayName);
    await fillCredentials(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account already uses this email",
    );
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "false");
  });

  it("shows one message for invalid credentials and lets the user retry successfully", async () => {
    fetchMock
      .mockResolvedValueOnce(problem(401))
      .mockImplementation((path) => Promise.resolve(authResponse(path)));
    const { user, router } = renderRoute("/login");
    await fillCredentials(user);
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(router.state.location.pathname).toBe("/login");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText(account.displayName)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/account");
  });

  it("redirects a signed-out visitor from /account to /login", async () => {
    fetchMock.mockResolvedValue(problem(401));
    const { router } = renderRoute("/account");

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("offers a session-check retry instead of treating a network failure as sign-out", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(Response.json(currentUser));
    const { user, router } = renderRoute("/account");

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not check your session.");
    expect(router.state.location.pathname).toBe("/account");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(account.displayName)).toBeInTheDocument();
  });

  it("stays on the account after a failed logout and redirects when a retry succeeds", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(currentUser))
      .mockResolvedValueOnce(problem(503))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { user, router } = renderRoute("/account");

    await user.click(await screen.findByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not log out.");
    expect(screen.getByText(account.displayName)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });
});
