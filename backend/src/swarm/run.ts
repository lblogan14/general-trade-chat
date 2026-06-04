import { randomUUID } from "node:crypto";
import type { Recommendation, RecommendationRun, Scope } from "@gtas/shared";
import { logger } from "../logger.js";
import { buildSwarmGraph } from "./graph.js";

/**
 * Run the full swarm over a scope: one graph invocation per symbol, collected
 * into a single {@link RecommendationRun}. Pure with respect to persistence —
 * callers (API / scheduler) decide whether/how to save the result.
 *
 * Symbols are processed sequentially to stay within data-source / LLM rate
 * limits. Switch to bounded parallelism once you've confirmed your tier limits.
 */
export async function runSwarm(scope: Scope): Promise<RecommendationRun> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const graph = buildSwarmGraph();
  const recommendations: Recommendation[] = [];

  logger.info("swarm.run.start", { runId: id, symbols: scope.symbols });

  for (const symbol of scope.symbols) {
    try {
      const result = await graph.invoke({ symbol, scope });
      if (result.recommendation) {
        recommendations.push(result.recommendation);
      }
    } catch (err) {
      logger.error("swarm.symbol.failed", { runId: id, symbol, error: String(err) });
    }
  }

  logger.info("swarm.run.complete", { runId: id, count: recommendations.length });

  return {
    id,
    status: "completed",
    scope,
    recommendations,
    createdAt,
    completedAt: new Date().toISOString(),
  };
}
