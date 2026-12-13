import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

const requestIdPattern = /^[\w-]{1,128}$/;

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = headerValue(req.headers["x-request-id"]);
  const id = incoming !== undefined && requestIdPattern.test(incoming) ? incoming : randomUUID();
  req.id = id;
  res.setHeader("X-Request-Id", id);
  next();
};
