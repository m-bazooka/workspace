import { createServer } from "node:http";
import { createApp } from "./app.js";
import { EnvError, readEnv } from "./config/env.js";
import pino from "pino";

const env = readEnvOrExit(process.env);
const logger = pino({ level: env.LOG_LEVEL });
const app = createApp({ logger });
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
      process.exit(0);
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
