import cron from "node-cron";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { runAndPersist } from "../swarm/run-and-persist.js";

/**
 * Optional in-process scheduler (node-cron). Convenient for single-process
 * deploys; for anything serious prefer an external scheduler invoking
 * `pnpm swarm:run` so a crashed API process can't drop scheduled runs.
 */
export function startScheduler(): void {
  if (!cron.validate(env.SWARM_CRON)) {
    logger.error("scheduler.invalid_cron", { expr: env.SWARM_CRON });
    return;
  }

  cron.schedule(env.SWARM_CRON, () => {
    logger.info("scheduler.tick", { expr: env.SWARM_CRON });
    runAndPersist().catch((err) => logger.error("scheduler.run_failed", { error: String(err) }));
  });

  logger.info("scheduler.started", { expr: env.SWARM_CRON });
}
