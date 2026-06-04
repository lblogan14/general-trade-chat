import { serve } from "@hono/node-server";
import { createApp } from "./api/app.js";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { startScheduler } from "./scheduler/scheduler.js";

const app = createApp();

serve({ fetch: app.fetch, port: env.BACKEND_PORT }, (info) => {
  logger.info("api.listening", { port: info.port, agentMode: env.AGENT_MODE });
});

// Optional in-process scheduler. In production prefer system/container cron
// calling `pnpm swarm:run`; this is for convenience in single-process deploys.
if (env.SCHEDULER_ENABLED) {
  startScheduler();
}
