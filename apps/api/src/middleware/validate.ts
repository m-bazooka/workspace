import type { Request, RequestHandler } from "express";
import type { z } from "zod";
import { ValidationError } from "../shared/errors.js";

type RequestInput = { body?: unknown; params?: unknown; query?: unknown };

// Keep parsed data separate from Express's input properties. In Express 5,
// req.query is a getter; downstream code should use res.locals.validated.
export function validate<Output extends RequestInput>(
  schema: z.ZodType<Output>,
): RequestHandler<Request["params"], unknown, unknown, Request["query"], { validated: Output }> {
  return async (req, res, next) => {
    const result = await schema.safeParseAsync({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      next(
        new ValidationError(
          result.error.issues.map(({ path, message }) => ({
            path: path.map(String).join("."),
            message,
          })),
        ),
      );
      return;
    }

    res.locals.validated = result.data;
    next();
  };
}
