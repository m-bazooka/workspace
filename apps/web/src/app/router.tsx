import type { RouteObject } from "react-router";
import { AccountPage } from "@/features/auth/AccountPage";
import { LoginPage, RegisterPage } from "@/features/auth/AuthPages";
import { CreateOrganizationPage } from "@/features/organizations/CreateOrganizationPage";
import { OrganizationPage } from "@/features/organizations/OrganizationPage";
import { StatusPage } from "@/features/system/StatusPage";
import { AppShell } from "./AppShell";
import { RequireSession } from "./RequireSession";

export const routes: RouteObject[] = [
  { path: "/", element: <StatusPage /> },
  { path: "/register", element: <RegisterPage /> },
  { path: "/login", element: <LoginPage /> },
  { path: "/account", element: <AccountPage /> },
  {
    element: (
      <RequireSession>
        <AppShell />
      </RequireSession>
    ),
    children: [
      { path: "/orgs/new", element: <CreateOrganizationPage /> },
      { path: "/orgs/:orgId", element: <OrganizationPage /> },
    ],
  },
];
