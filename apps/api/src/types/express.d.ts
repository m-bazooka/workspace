import type { OrganizationMembership, PublicUser } from "@workspace/contracts";
import "express";

declare global {
  namespace Express {
    interface Request {
      id: string;
      user?: PublicUser;
      membership?: OrganizationMembership;
    }
  }
}
