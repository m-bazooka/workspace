import { publicUserSchema, type RegisterRequest } from "@workspace/contracts";
import type { Request, RequestHandler } from "express";
import type { Pool } from "pg";
import type { Env } from "../../config/env.js";
import { register } from "./auth.service.js";
import { setSessionCookie } from "./session.js";

type RegisterHandler = RequestHandler<
  Request["params"],
  unknown,
  unknown,
  Request["query"],
  { validated: { body: RegisterRequest } }
>;

export function registerController(database: Pool, environment: Env["NODE_ENV"]): RegisterHandler {
  return async (_req, res) => {
    const { user, token } = await register(database, res.locals.validated.body);
    const body = publicUserSchema.parse(user);

    res.setHeader("Cache-Control", "no-store");
    setSessionCookie(res, token, environment);
    res.status(201).json(body);
  };
}
