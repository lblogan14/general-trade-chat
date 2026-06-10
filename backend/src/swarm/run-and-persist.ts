import { defaultScope, type RecommendationRun, type Scope, scopeSchema } from "@gtas/shared";
import { logger } from "../logger.js";
import { runSwarm } from "./run.js";
import { buildScopeFromPool } from "./scope-from-pool.js";

/**
 * Resolve the scope for a headless run, in priority order:
 *  1. `GTAS_SCOPE_JSON` env (a JSON Scope) — explicit one-off override.
 *  2. The saved preference pool (built into a scope).
 *  3. The shared default scope — when no override, no pool, or no database.
 *
 * Every step fails soft to the next, so a run always has a usable universe.
 */
export async function resolveScope(): Promise<Scope> {
  const raw = process.env.GTAS_SCOPE_JSON;
  if (raw) {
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

  // Build from the saved pool; fail soft to the default if the DB is unreachable.
  try {
    const { getPool } = await import("../persistence/pool-repo.js");
    const scope = buildScopeFromPool(await getPool());
    logger.info("scope.from_pool", { symbols: scope.symbols });
    return scope;
  } catch (err) {
    logger.warn("scope.pool_unavailable_fallback_default", { error: String(err) });
    return defaultScope;
  }
}

/**
 * Run the swarm and persist the result. Persistence is best-effort so a run
 * still completes (and prints output) when no database is reachable — important
 * for stub-mode demos and CI smoke runs.
 */
export async function runAndPersist(scope?: Scope): Promise<RecommendationRun> {
  const resolved = scope ?? (await resolveScope());
  const run = await runSwarm(resolved);
  try {
    const { saveRun } = await import("../persistence/repositories.js");
    await saveRun(run);
    logger.info("run.persisted", { runId: run.id });
  } catch (err) {
    logger.warn("run.persist_skipped", { runId: run.id, error: String(err) });
  }
  return run;
}
