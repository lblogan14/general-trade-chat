import { defaultScope, type RecommendationRun, type Scope, scopeSchema } from "@gtas/shared";
import { logger } from "../logger.js";
import { runSwarm } from "./run.js";

/**
 * Resolve the scope for a headless run: `GTAS_SCOPE_JSON` env (a JSON Scope) if
 * present and valid, otherwise the shared default scope.
 */
export function resolveScope(): Scope {
  const raw = process.env.GTAS_SCOPE_JSON;
  if (!raw) return defaultScope;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    logger.warn("scope.invalid_json_fallback_default", { error: String(err) });
    return defaultScope;
  }
  const parsed = scopeSchema.safeParse(json);
  if (!parsed.success) {
    logger.warn("scope.invalid_env_fallback_default", { error: parsed.error.message });
    return defaultScope;
  }
  return parsed.data;
}

/**
 * Run the swarm and persist the result. Persistence is best-effort so a run
 * still completes (and prints output) when no database is reachable — important
 * for stub-mode demos and CI smoke runs.
 */
export async function runAndPersist(scope: Scope = resolveScope()): Promise<RecommendationRun> {
  const run = await runSwarm(scope);
  try {
    const { saveRun } = await import("../persistence/repositories.js");
    await saveRun(run);
    logger.info("run.persisted", { runId: run.id });
  } catch (err) {
    logger.warn("run.persist_skipped", { runId: run.id, error: String(err) });
  }
  return run;
}
