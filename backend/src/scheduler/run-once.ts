import { logger } from "../logger.js";
import { closePool } from "../persistence/db.js";
import { runAndPersist } from "../swarm/run-and-persist.js";

/**
 * Headless cron entrypoint. Runs the swarm once over the resolved scope and
 * exits. Wire this into system/container cron or a cloud scheduler:
 *
 *   30 13 * * 1-5  cd /app && pnpm swarm:run
 */
async function main(): Promise<void> {
  const run = await runAndPersist();
  logger.info("swarm.cron.done", {
    runId: run.id,
    recommendations: run.recommendations.map((r) => ({
      symbol: r.symbol,
      action: r.action,
      conviction: r.conviction,
    })),
  });
  await closePool();
}

main()
  .catch((err) => {
    logger.error("swarm.cron.failed", { error: String(err) });
    process.exitCode = 1;
  })
  .finally(() => closePool().catch(() => {}));
