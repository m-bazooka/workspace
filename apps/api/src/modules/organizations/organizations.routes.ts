import { createOrganizationRequestSchema } from "@workspace/contracts";
import { Router } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { validate } from "../../middleware/validate.js";
import {
  createOrganizationController,
  listOrganizationsController,
} from "./organizations.controller.js";

const createOrganizationInput = z.object({ body: createOrganizationRequestSchema });

export function createOrganizationsRouter(database: Pool): Router {
  const router = Router();
  router.use(authenticate(database));
  router.post("/", validate(createOrganizationInput), createOrganizationController(database));
  router.get("/", listOrganizationsController(database));
  return router;
}
