import type { ErrorRequestHandler } from "express";
import { AppError, InvalidJsonError } from "../shared/errors.js";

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
  const requestId = req.id;
  const problem = isInvalidJson(error)
    ? new InvalidJsonError()
    : error instanceof AppError
      ? error
      : null;

  if (problem === null) {
    req.log.error({ err: error }, "Unhandled error");
    res.status(500).contentType("application/problem+json").json({
      type: "https://workspace.dev/problems/internal-error",
      title: "Internal error",
      status: 500,
      detail: "An unexpected error occurred.",
      requestId,
    });
    return;
  }

  res.status(problem.status).contentType("application/problem+json").json({
    type: problem.type,
    title: problem.title,
    status: problem.status,
    detail: problem.detail,
    requestId,
  });
};
