import { healthResponseSchema } from "@workspace/contracts";
import type { RequestHandler } from "express";
import type { Pool } from "pg";

export function readinessHandler(options: { database?: Pool; version: string }): RequestHandler {
  return async (req, res) => {
    try {
      if (!options.database) {
        throw new Error("No database pool configured");
      }
      await options.database.query("SELECT 1");
    } catch (error) {
      // Log only the error object. pg errors do not carry the password, and we
      // never log the connection string.
      req.log.error({ err: error }, "Readiness check failed");
      const body = healthResponseSchema.parse({
        status: "error",
        version: options.version,
        checks: { database: "down" },
      });
      res.status(503).json(body);
      return;
    }

    const body = healthResponseSchema.parse({
      status: "ok",
      version: options.version,
      checks: { database: "up" },
    });
    res.status(200).json(body);
  };
}
