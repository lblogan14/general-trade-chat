import { serve } from "@hono/node-server";
import { createApp } from "./api/app.js";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { closePool } from "./persistence/db.js";
import { startScheduler } from "./scheduler/scheduler.js";

const app = createApp();

const server = serve({ fetch: app.fetch, port: env.BACKEND_PORT }, (info) => {
  logger.info("api.listening", { port: info.port, agentMode: env.AGENT_MODE });
});

// Optional in-process scheduler. In production prefer system/container cron
// calling `pnpm swarm:run`; this is for convenience in single-process deploys.
const scheduledTask = env.SCHEDULER_ENABLED ? startScheduler() : undefined;

// Graceful shutdown: stop the cron task, close the HTTP server, and drain the
// DB pool so deploys/restarts don't leak connections or interrupt cleanup.
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("api.shutdown", { signal });
  scheduledTask?.stop();
  // Wait for in-flight requests to finish before draining the DB pool.
  await new Promise<void>((resolve) => {
    server.close((err) => {
      if (err) logger.warn("api.shutdown.server_close_failed", { error: String(err) });
      resolve();
    });
  });
  try {
    await closePool();
  } catch (err) {
    logger.warn("api.shutdown.pool_close_failed", { error: String(err) });
  }
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
