import { randomUUID } from "node:crypto";
import type { ProblemDetails } from "@workspace/contracts";
import type { ErrorRequestHandler } from "express";
import { AppError, InvalidJsonError, ValidationError } from "../shared/errors.js";

function isInvalidJson(error: unknown): boolean {
  return (
    error instanceof SyntaxError &&
    "status" in error &&
    error.status === 400 &&
    "type" in error &&
    error.type === "entity.parse.failed"
  );
}

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const requestId = typeof req.id === "string" ? req.id : randomUUID();
  let problem = isInvalidJson(error)
    ? new InvalidJsonError()
    : error instanceof AppError
      ? error
      : null;

  if (problem === null) {
    req.log.error({ err: error }, "Unhandled error");
    problem = new AppError(
      500,
      "Internal error",
      "https://workspace.dev/problems/internal-error",
      "An unexpected error occurred.",
    );
  }

  const body: ProblemDetails = {
    type: problem.type,
    title: problem.title,
    status: problem.status,
    detail: problem.detail,
    requestId,
    ...(problem instanceof ValidationError ? { errors: [...problem.errors] } : {}),
  };
  res.setHeader("X-Request-Id", requestId);
  res.status(problem.status).contentType("application/problem+json").json(body);
};
