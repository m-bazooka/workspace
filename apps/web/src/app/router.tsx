import type { RouteObject } from "react-router";
import { AccountPage } from "@/features/auth/AccountPage";
import { LoginPage, RegisterPage } from "@/features/auth/AuthPages";
import { StatusPage } from "@/features/system/StatusPage";

export const routes: RouteObject[] = [
  { path: "/", element: <StatusPage /> },
  { path: "/register", element: <RegisterPage /> },
  { path: "/login", element: <LoginPage /> },
  { path: "/account", element: <AccountPage /> },
];
