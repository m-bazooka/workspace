import { loginRequestSchema, registerRequestSchema } from "@workspace/contracts";
import { Router } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import type { Env } from "../../config/env.js";
import { validate } from "../../middleware/validate.js";
import { loginController, logoutController, registerController } from "./auth.controller.js";

const registerInput = z.object({ body: registerRequestSchema });
const loginInput = z.object({ body: loginRequestSchema });

export function createAuthRouter(database: Pool, environment: Env["NODE_ENV"]): Router {
  const router = Router();
  router.post("/register", validate(registerInput), registerController(database, environment));
  router.post("/login", validate(loginInput), loginController(database, environment));
  router.post("/logout", logoutController(database, environment));
  return router;
}
