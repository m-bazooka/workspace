import { loginRequestSchema, registerRequestSchema } from "@workspace/contracts";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Pool } from "pg";
import { z } from "zod";
import type { Env } from "../../config/env.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../shared/errors.js";
import {
  currentUserController,
  loginController,
  logoutController,
  registerController,
} from "./auth.controller.js";

const registerInput = z.object({ body: registerRequestSchema });
const loginInput = z.object({ body: loginRequestSchema });

export function createAuthRouter(database: Pool, environment: Env["NODE_ENV"]): Router {
  const router = Router();
  const loginRateLimit = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next(
        new AppError(
          429,
          "Too many requests",
          "https://workspace.dev/problems/rate-limited",
          "Too many login attempts. Try again shortly.",
        ),
      );
    },
  });
  router.post("/register", validate(registerInput), registerController(database, environment));
  router.post(
    "/login",
    loginRateLimit,
    validate(loginInput),
    loginController(database, environment),
  );
  router.post("/logout", logoutController(database, environment));
  router.get(
    "/me",
    (_req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
    authenticate(database),
    currentUserController(database),
  );
  return router;
}
