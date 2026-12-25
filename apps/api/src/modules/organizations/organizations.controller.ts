import {
  organizationListResponseSchema,
  organizationSchema,
  type CreateOrganizationRequest,
} from "@workspace/contracts";
import type { Request, RequestHandler } from "express";
import type { Pool } from "pg";
import { UnauthorizedError } from "../../shared/errors.js";
import { createOrganization, listOrganizations } from "./organizations.service.js";

type OrganizationBodyHandler<Body> = RequestHandler<
  Request["params"],
  unknown,
  unknown,
  Request["query"],
  { validated: { body: Body } }
>;

function requireUser(req: Request) {
  if (!req.user) {
    throw new UnauthorizedError();
  }
  return req.user;
}

export function createOrganizationController(
  database: Pool,
): OrganizationBodyHandler<CreateOrganizationRequest> {
  return async (req, res) => {
    const user = requireUser(req);
    const organization = await createOrganization(database, user.id, res.locals.validated.body);
    const body = organizationSchema.parse(organization);

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Location", `/api/v1/organizations/${body.id}`);
    res.status(201).json(body);
  };
}

export function listOrganizationsController(database: Pool): RequestHandler {
  return async (req, res) => {
    const user = requireUser(req);
    const data = await listOrganizations(database, user.id);
    const body = organizationListResponseSchema.parse({ data });

    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(body);
  };
}
