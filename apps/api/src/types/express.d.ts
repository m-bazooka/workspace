import type { PublicUser } from "@workspace/contracts";
import "express";

declare global {
  namespace Express {
    interface Request {
      id: string;
      user?: PublicUser;
    }
  }
}
