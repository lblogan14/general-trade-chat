import cron, { type ScheduledTask } from "node-cron";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { runAndPersist } from "../swarm/run-and-persist.js";

/**
 * Optional in-process scheduler (node-cron). Convenient for single-process
 * deploys; for anything serious prefer an external scheduler invoking
 * `pnpm swarm:run` so a crashed API process can't drop scheduled runs.
 *
 * Returns the task handle so the caller can `.stop()` it on shutdown. Guards
 * against overlapping runs (a slow live run won't be re-entered by the next tick).
 */
export function startScheduler(): ScheduledTask | undefined {
  if (!cron.validate(env.SWARM_CRON)) {
    logger.error("scheduler.invalid_cron", { expr: env.SWARM_CRON });
    return undefined;
  }

  let running = false;
  const task = cron.schedule(env.SWARM_CRON, () => {
    if (running) {
      logger.warn("scheduler.skip_overlap", { expr: env.SWARM_CRON });
      return;
    }
    running = true;
    logger.info("scheduler.tick", { expr: env.SWARM_CRON });
    runAndPersist()
      .catch((err) => logger.error("scheduler.run_failed", { error: String(err) }))
      .finally(() => {
        running = false;
      });
  });

  logger.info("scheduler.started", { expr: env.SWARM_CRON });
  return task;
}
