import { createServer } from "node:http";
import { createApp } from "./app.js";
import { EnvError, readEnv } from "./config/env.js";
import { closePool, createPool } from "./db/pool.js";
import pino from "pino";

const env = readEnvOrExit(process.env);
const logger = pino({ level: env.LOG_LEVEL });
const pool = createPool(env.DATABASE_URL);
const app = createApp({
  logger,
  database: pool,
  appOrigin: env.APP_ORIGIN,
  environment: env.NODE_ENV,
});
const server = createServer(app);

server.listen(env.PORT, env.HOST, () => {
  logger.info({ host: env.HOST, port: env.PORT }, "API listening");
});

server.on("error", (error) => {
  logger.fatal({ err: error }, "HTTP server failed");
  process.exit(1);
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    logger.info({ signal }, "Shutting down");
    server.close((closeError) => {
      if (closeError) {
        logger.error({ err: closeError }, "HTTP server close failed");
        process.exit(1);
      }
      logger.info("HTTP server closed");
      closePool(pool).then(
        () => {
          logger.info("Database pool closed");
          process.exit(0);
        },
        (poolError: unknown) => {
          logger.error({ err: poolError }, "Database pool close failed");
          process.exit(1);
        },
      );
    });
  });
}

function readEnvOrExit(source: NodeJS.ProcessEnv) {
  try {
    return readEnv(source);
  } catch (error) {
    if (error instanceof EnvError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
