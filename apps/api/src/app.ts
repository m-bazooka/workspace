import { liveResponseSchema } from "@workspace/contracts";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Pool } from "pg";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import type { Env } from "./config/env.js";
import { readinessHandler } from "./health/health.routes.js";
import { csrf } from "./middleware/csrf.js";
import { errorHandler } from "./middleware/error-handler.js";
import { requestId } from "./middleware/request-id.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createOrganizationsRouter } from "./modules/organizations/organizations.routes.js";
import { NotFoundError } from "./shared/errors.js";

const API_V1_PATH = "/api/v1";

export function createApp(options: {
  logger: Logger;
  appOrigin: string;
  database?: Pool;
  environment?: Env["NODE_ENV"];
  version?: string;
}): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(requestId);
  app.use(helmet());
  app.use(
    pinoHttp({
      logger: options.logger,
      genReqId: (req) => req.id,
      redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
    }),
  );
  app.use(API_V1_PATH, csrf(options.appOrigin));
  app.use(express.json({ limit: "100kb" }));

  app.get("/health/live", (_req, res) => {
    const body = liveResponseSchema.parse({ status: "ok" });
    res.status(200).json(body);
  });

  app.get(
    "/health/ready",
    readinessHandler({
      ...(options.database ? { database: options.database } : {}),
      version: options.version ?? "0.0.0",
    }),
  );

  const apiV1Router = express.Router();
  if (options.database) {
    apiV1Router.use(
      "/auth",
      createAuthRouter(options.database, options.environment ?? "production"),
    );
    apiV1Router.use("/organizations", createOrganizationsRouter(options.database));
  }
  app.use(API_V1_PATH, apiV1Router);

  app.use((req, _res, next) => {
    next(new NotFoundError(`No route matches ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
