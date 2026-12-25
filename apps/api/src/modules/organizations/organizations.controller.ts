import {
  organizationListResponseSchema,
  organizationSchema,
  type CreateOrganizationRequest,
  type RenameOrganizationRequest,
} from "@workspace/contracts";
import type { Request, RequestHandler } from "express";
import type { Pool } from "pg";
import { NotFoundError, UnauthorizedError } from "../../shared/errors.js";
import {
  createOrganization,
  getOrganization,
  listOrganizations,
  renameOrganization,
} from "./organizations.service.js";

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

function requireMembership(req: Request) {
  if (!req.membership) {
    throw new NotFoundError("Organization not found.");
  }
  return req.membership;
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

export function getOrganizationController(database: Pool): RequestHandler {
  return async (req, res) => {
    const membership = requireMembership(req);
    const organization = await getOrganization(database, membership);
    const body = organizationSchema.parse(organization);

    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(body);
  };
}

export function renameOrganizationController(
  database: Pool,
): OrganizationBodyHandler<RenameOrganizationRequest> {
  return async (req, res) => {
    const membership = requireMembership(req);
    const organization = await renameOrganization(database, membership, res.locals.validated.body);
    const body = organizationSchema.parse(organization);

    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(body);
  };
}
