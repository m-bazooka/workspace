import {
  createOrganizationRequestSchema,
  renameOrganizationRequestSchema,
} from "@workspace/contracts";
import { Router } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { requireOrgMember } from "../../middleware/require-org-member.js";
import { validate } from "../../middleware/validate.js";
import {
  createOrganizationController,
  getOrganizationController,
  listOrganizationsController,
  renameOrganizationController,
} from "./organizations.controller.js";

const createOrganizationInput = z.object({ body: createOrganizationRequestSchema });
const renameOrganizationInput = z.object({ body: renameOrganizationRequestSchema });

export function createOrganizationsRouter(database: Pool): Router {
  const router = Router();
  router.use(authenticate(database));
  router.post("/", validate(createOrganizationInput), createOrganizationController(database));
  router.get("/", listOrganizationsController(database));
  router.get("/:orgId", requireOrgMember(database), getOrganizationController(database));
  router.patch(
    "/:orgId",
    requireOrgMember(database),
    validate(renameOrganizationInput),
    renameOrganizationController(database),
  );
  return router;
}
