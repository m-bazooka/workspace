import {
  currentUserSchema,
  publicUserSchema,
  type LoginRequest,
  type RegisterRequest,
} from "@workspace/contracts";
import type { Request, RequestHandler } from "express";
import type { Pool } from "pg";
import type { Env } from "../../config/env.js";
import { UnauthorizedError } from "../../shared/errors.js";
import { listCurrentUserMemberships } from "../organizations/organizations.service.js";
import { login, logout, register } from "./auth.service.js";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "./session.js";

type AuthBodyHandler<Body> = RequestHandler<
  Request["params"],
  unknown,
  unknown,
  Request["query"],
  { validated: { body: Body } }
>;

export function registerController(
  database: Pool,
  environment: Env["NODE_ENV"],
): AuthBodyHandler<RegisterRequest> {
  return async (_req, res) => {
    const { user, token } = await register(database, res.locals.validated.body);
    const body = publicUserSchema.parse(user);

    res.setHeader("Cache-Control", "no-store");
    setSessionCookie(res, token, environment);
    res.status(201).json(body);
  };
}

export function loginController(
  database: Pool,
  environment: Env["NODE_ENV"],
): AuthBodyHandler<LoginRequest> {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const { user, token } = await login(
      database,
      res.locals.validated.body,
      readSessionToken(req.get("Cookie")),
    );
    const body = publicUserSchema.parse(user);
    setSessionCookie(res, token, environment);
    res.status(200).json(body);
  };
}

export function logoutController(database: Pool, environment: Env["NODE_ENV"]): RequestHandler {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    await logout(database, readSessionToken(req.get("Cookie")));
    clearSessionCookie(res, environment);
    res.status(204).end();
  };
}

export function currentUserController(database: Pool): RequestHandler {
  return async (req, res) => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const memberships = await listCurrentUserMemberships(database, req.user.id);
    res.status(200).json(currentUserSchema.parse({ ...req.user, memberships }));
  };
}
