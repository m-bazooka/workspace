import type { RequestHandler } from "express";
import { ForbiddenError } from "../shared/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function csrf(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (
      SAFE_METHODS.has(req.method) ||
      (req.get("Origin") === appOrigin && req.get("X-Requested-With") === "XMLHttpRequest")
    ) {
      next();
      return;
    }

    next(new ForbiddenError("The request did not pass the CSRF check."));
  };
}
