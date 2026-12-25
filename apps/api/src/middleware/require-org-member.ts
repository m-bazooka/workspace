import type { RequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { loadMembership } from "../modules/organizations/organizations.service.js";
import { NotFoundError, UnauthorizedError } from "../shared/errors.js";

const organizationIdSchema = z.uuid();

// Missing membership is 404, not 403: 403 would confirm that the organization exists.
export function requireOrgMember(database: Pool): RequestHandler {
  return async (req, _res, next) => {
    if (!req.user) {
      throw new UnauthorizedError();
    }

    const organizationId = organizationIdSchema.safeParse(req.params["orgId"]);
    if (!organizationId.success) {
      throw new NotFoundError("Organization not found.");
    }

    const membership = await loadMembership(database, organizationId.data, req.user.id);
    if (membership === null) {
      throw new NotFoundError("Organization not found.");
    }

    req.membership = membership;
    next();
  };
}
