import {
  CANDLE_RANGE_DAYS,
  candleRangeSchema,
  candlesResponseSchema,
  defaultScope,
  discoveredPatchSchema,
  emptyPool,
  feedbackInputSchema,
  feedbackSchema,
  healthResponseSchema,
  listRunsResponseSchema,
  type Pool,
  poolSchema,
  poolUpdateInputSchema,
  quotesResponseSchema,
  recommendationRunSchema,
  triggerRunInputSchema,
} from "@gtas/shared";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { type ZodType, z } from "zod";
import pkg from "../../package.json" with { type: "json" };
import { getCandleSeries } from "../data/candles.js";
import { getNewsForSymbols, getQuotes } from "../data/market.js";
import { discoverSymbols } from "../discovery/discover.js";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { getPool, savePool } from "../persistence/pool-repo.js";
import { getRun, listRuns, saveFeedback, saveRun } from "../persistence/repositories.js";
import { runSwarm } from "../swarm/run.js";
import { buildScopeFromPool } from "../swarm/scope-from-pool.js";

/**
 * Validate an outbound payload against its shared schema (dev only) so contract
 * drift surfaces in logs without ever breaking a response.
 */
function checked<T>(schema: ZodType<T>, data: T, route: string): T {
  if (env.NODE_ENV !== "production") {
    const r = schema.safeParse(data);
    if (!r.success) logger.warn("api.response_drift", { route, error: r.error.message });
  }
  return data;
}

function parseSymbols(raw: string | undefined, max: number): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, max);
}

const VERSION = pkg.version;
const uuidSchema = z.string().uuid();

/**
 * Build the Hono app. Separated from the server bootstrap so it can be unit
 * tested via `app.request(...)` without opening a port.
 */
export function createApp() {
  const app = new Hono();

  app.use("*", cors({ origin: env.CORS_ORIGINS }));

  app.onError((err, c) => {
    logger.error("api.error", { path: c.req.path, error: String(err) });
    return c.json({ error: "Internal Server Error" }, 500);
  });

  app.get("/api/health", (c) =>
    c.json(
      checked(
        healthResponseSchema,
        { status: "ok", agentMode: env.AGENT_MODE, version: VERSION } as const,
        "GET /api/health",
      ),
    ),
  );

  app.get("/api/runs", async (c) => {
    // Clamp limit to a sane window to avoid unbounded / non-positive pages.
    const raw = Number(c.req.query("limit") ?? 20);
    const limit = Math.min(Math.max(Math.trunc(Number.isFinite(raw) ? raw : 20), 1), 100);
    const runs = await listRuns(limit);
    return c.json(checked(listRunsResponseSchema, { runs }, "GET /api/runs"));
  });

  app.get("/api/runs/:id", async (c) => {
    const id = uuidSchema.safeParse(c.req.param("id"));
    if (!id.success) return c.json({ error: "Invalid run id" }, 400);
    const run = await getRun(id.data);
    if (!run) return c.json({ error: "Run not found" }, 404);
    return c.json(checked(recommendationRunSchema, run, "GET /api/runs/:id"));
  });

  // Triggers a run synchronously. For heavy live runs, move this behind a job
  // queue (e.g. BullMQ) and return 202 with the run id to poll.
  app.post("/api/runs", async (c) => {
    const parsed = triggerRunInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Invalid scope", details: parsed.error.flatten() }, 400);
    }
    // No explicit scope → build one from the saved preference pool (fail soft to
    // the default if the pool is empty or the database is unreachable).
    let scope = parsed.data.scope;
    if (!scope) {
      try {
        scope = buildScopeFromPool(await getPool());
      } catch (err) {
        logger.warn("run.pool_scope_failed_default", { error: String(err) });
        scope = defaultScope;
      }
    }
    const run = await runSwarm(scope);
    // Persist best-effort: never discard a (potentially expensive) computed run
    // just because the database is unavailable.
    try {
      await saveRun(run);
    } catch (err) {
      logger.warn("run.persist_failed", { runId: run.id, error: String(err) });
    }
    return c.json(checked(recommendationRunSchema, run, "POST /api/runs"), 201);
  });

  // Real live quotes (Finnhub). Fails soft to an empty list.
  app.get("/api/quotes", async (c) => {
    const symbols = parseSymbols(c.req.query("symbols"), 20);
    if (symbols.length === 0) return c.json({ quotes: [] });
    return c.json(
      checked(quotesResponseSchema, { quotes: await getQuotes(symbols) }, "GET /api/quotes"),
    );
  });

  // Real company news (Finnhub). Fails soft to an empty list.
  app.get("/api/news", async (c) => {
    const symbols = parseSymbols(c.req.query("symbols"), 10);
    if (symbols.length === 0) return c.json({ news: [] });
    return c.json({ news: await getNewsForSymbols(symbols) });
  });

  app.post("/api/feedback", async (c) => {
    const parsed = feedbackInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Invalid feedback", details: parsed.error.flatten() }, 400);
    }
    // The runId must reference a persisted run (FK). Surface a clean 404 rather
    // than an opaque 500 when it doesn't exist.
    const existing = await getRun(parsed.data.runId);
    if (!existing) {
      return c.json({ error: "Unknown runId — feedback must reference an existing run" }, 404);
    }
    const feedback = await saveFeedback(parsed.data);
    return c.json(checked(feedbackSchema, feedback, "POST /api/feedback"), 201);
  });

  // ---- Preference pool -----------------------------------------------------

  // Current pool. Fails soft to an empty pool so the UI works without a DB.
  app.get("/api/pool", async (c) => {
    try {
      return c.json(checked(poolSchema, await getPool(), "GET /api/pool"));
    } catch (err) {
      logger.warn("pool.read_failed_empty", { error: String(err) });
      return c.json(emptyPool(new Date().toISOString()));
    }
  });

  // Replace the curated halves (pinned / fields / maxSymbols). Leaves discovered
  // untouched. Persistence is best-effort; the merged pool is always returned so
  // the edit takes effect for the session even when no DB is reachable.
  app.put("/api/pool", async (c) => {
    const parsed = poolUpdateInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Invalid pool", details: parsed.error.flatten() }, 400);
    }
    const next = await mergeAndSavePool((current) => ({
      ...current,
      pinned: parsed.data.pinned ?? current.pinned,
      fields: parsed.data.fields ?? current.fields,
      maxSymbols: parsed.data.maxSymbols ?? current.maxSymbols,
    }));
    return c.json(checked(poolSchema, next, "PUT /api/pool"));
  });

  // Expand the pool's fields into candidate tickers (LLM in live mode, curated
  // fallback otherwise). New, unapproved discoveries are merged in for vetting.
  app.post("/api/pool/discover", async (c) => {
    const next = await mergeAndSavePool(async (current) => {
      const have = new Set<string>([
        ...current.pinned.map((p) => p.symbol),
        ...current.discovered.map((d) => d.symbol),
      ]);
      const fresh = await discoverSymbols(current.fields, { exclude: have });
      return { ...current, discovered: [...current.discovered, ...fresh] };
    });
    return c.json(checked(poolSchema, next, "POST /api/pool/discover"));
  });

  // Approve and/or prune discovered tickers by symbol.
  app.patch("/api/pool/discovered", async (c) => {
    const parsed = discoveredPatchSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Invalid patch", details: parsed.error.flatten() }, 400);
    }
    const approve = new Set(parsed.data.approve);
    const reject = new Set(parsed.data.reject);
    const next = await mergeAndSavePool((current) => ({
      ...current,
      discovered: current.discovered
        .filter((d) => !reject.has(d.symbol))
        .map((d) => (approve.has(d.symbol) ? { ...d, approved: true } : d)),
    }));
    return c.json(checked(poolSchema, next, "PATCH /api/pool/discovered"));
  });

  // ---- Time-series candles -------------------------------------------------

  // Daily OHLCV for the given symbols. Each series fails soft to a synthetic
  // stand-in, so the response always covers every requested symbol.
  app.get("/api/candles", async (c) => {
    const symbols = parseSymbols(c.req.query("symbols"), 20);
    if (symbols.length === 0) return c.json({ series: [] });
    const range = candleRangeSchema.catch("3m").parse(c.req.query("range"));
    const days = CANDLE_RANGE_DAYS[range];
    const series = await Promise.all(symbols.map((s) => getCandleSeries(s, days)));
    return c.json(checked(candlesResponseSchema, { series }, "GET /api/candles"));
  });

  return app;
}

/**
 * Apply a mutation to the current pool, stamp `updatedAt`, and persist it
 * (best-effort). The (possibly unpersisted) next pool is returned so the caller
 * always reflects the edit — consistent with the app's soft-persistence model.
 */
async function mergeAndSavePool(mutate: (current: Pool) => Pool | Promise<Pool>): Promise<Pool> {
  let current: Pool;
  try {
    current = await getPool();
  } catch {
    current = emptyPool(new Date().toISOString());
  }
  const next: Pool = { ...(await mutate(current)), updatedAt: new Date().toISOString() };
  try {
    await savePool(next);
  } catch (err) {
    logger.warn("pool.persist_failed", { error: String(err) });
  }
  return next;
}

export type AppType = ReturnType<typeof createApp>;
