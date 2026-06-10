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

  const errors: string[] = [];
  for (const symbol of scope.symbols) {
    try {
      const result = await graph.invoke({ symbol, scope });
      if (result.recommendation) {
        recommendations.push(result.recommendation);
      } else {
        errors.push(`${symbol}: no recommendation produced`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${symbol}: ${message}`);
      logger.error("swarm.symbol.failed", { runId: id, symbol, error: message });
    }
  }

  // The run only "completed" if it produced at least one recommendation.
  // Zero recommendations for a non-empty scope is a failure, not silent success.
  const failed = recommendations.length === 0 && scope.symbols.length > 0;
  logger.info("swarm.run.complete", {
    runId: id,
    count: recommendations.length,
    failures: errors.length,
  });

  return {
    id,
    status: failed ? "failed" : "completed",
    scope,
    recommendations,
    error: errors.length > 0 ? errors.join("; ") : undefined,
    createdAt,
    completedAt: new Date().toISOString(),
  };
}
