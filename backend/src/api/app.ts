import {
  CANDLE_RANGE_DAYS,
  candleRangeSchema,
  candlesResponseSchema,
  type DiscoveredSymbol,
  discoveredPatchSchema,
  feedbackInputSchema,
  feedbackSchema,
  healthResponseSchema,
  listRunsResponseSchema,
  newsResponseSchema,
  type Pool,
  type PoolResponse,
  poolResponseSchema,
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
import { mapLimit } from "../lib/concurrency.js";
import { logger } from "../logger.js";
import { loadPool, savePool } from "../persistence/pool-repo.js";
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
  const seen = new Set<string>();
  for (const part of (raw ?? "").split(",")) {
    const s = part.trim().toUpperCase();
    if (s) seen.add(s);
    if (seen.size >= max) break;
  }
  // Dedupe before slicing so `?symbols=AAPL,AAPL` doesn't fire duplicate
  // rate-limited upstream calls, return duplicate rows, or crowd out distinct
  // symbols within the `max` window.
  return [...seen];
}

const VERSION = pkg.version;
const uuidSchema = z.string().uuid();

/** Only one synchronous swarm run executes at a time (see POST /api/runs). */
let runInFlight = false;
/** Client-facing deadline for a synchronous run before returning 504. */
const RUN_DEADLINE_MS = 180_000;
/** Max concurrent Alpha Vantage candle fetches (tight ~25/day free tier). */
const CANDLE_FETCH_CONCURRENCY = 3;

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
    // Fail soft to an empty page — stub mode runs without a database, and the
    // dashboard treats "no runs" gracefully while a 500 would look like an outage.
    let runs: Awaited<ReturnType<typeof listRuns>>;
    try {
      runs = await listRuns(limit);
    } catch (err) {
      logger.warn("runs.list_failed_empty", { error: String(err) });
      runs = [];
    }
    return c.json(checked(listRunsResponseSchema, { runs }, "GET /api/runs"));
  });

  app.get("/api/runs/:id", async (c) => {
    const id = uuidSchema.safeParse(c.req.param("id"));
    if (!id.success) return c.json({ error: "Invalid run id" }, 400);
    let run: Awaited<ReturnType<typeof getRun>>;
    try {
      run = await getRun(id.data);
    } catch (err) {
      logger.warn("runs.get_failed", { runId: id.data, error: String(err) });
      return c.json({ error: "Run storage unavailable" }, 503);
    }
    if (!run) return c.json({ error: "Run not found" }, 404);
    return c.json(checked(recommendationRunSchema, run, "GET /api/runs/:id"));
  });

  // Triggers a run synchronously. For heavy live runs, move this behind a job
  // queue (e.g. BullMQ) and return 202 with the run id to poll.
  app.post("/api/runs", async (c) => {
    // An empty body is valid — scope is optional and falls back to the pool.
    const parsed = triggerRunInputSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ error: "Invalid scope", details: parsed.error.flatten() }, 400);
    }
    // One live run at a time. A second concurrent trigger would launch a full
    // parallel swarm (doubling LLM cost / rate-limit load), so reject it. The
    // guard releases only when the run truly settles (below), so a hung provider
    // call can't be piled onto by repeated clicks.
    if (runInFlight) {
      return c.json(
        { error: "A swarm run is already in progress — try again when it finishes." },
        429,
      );
    }
    runInFlight = true;
    // No explicit scope → build one from the saved preference pool. `loadPool`
    // never throws (memory/empty fallback) and an empty pool yields the default.
    const scope = parsed.data.scope ?? buildScopeFromPool((await loadPool()).pool);

    const runPromise = runSwarm(scope)
      .then(async (run) => {
        // Persist best-effort: never discard a (potentially expensive) computed
        // run just because the database is unavailable.
        try {
          await saveRun(run);
        } catch (err) {
          logger.warn("run.persist_failed", { runId: run.id, error: String(err) });
        }
        return run;
      })
      .finally(() => {
        runInFlight = false;
      });
    // Avoid an unhandled rejection if the deadline below wins the race first.
    runPromise.catch(() => undefined);

    // Bound how long the client is held open. The swarm has no abort path yet
    // (a future change would thread an AbortSignal through LangGraph + agents),
    // so on a deadline the run keeps executing server-side and the in-flight
    // guard stays held until it settles — the client simply isn't blocked forever.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("run_deadline_exceeded")), RUN_DEADLINE_MS);
    });
    try {
      const run = await Promise.race([runPromise, deadline]);
      return c.json(checked(recommendationRunSchema, run, "POST /api/runs"), 201);
    } catch (err) {
      if (err instanceof Error && err.message === "run_deadline_exceeded") {
        logger.warn("run.deadline_exceeded", { ms: RUN_DEADLINE_MS });
        return c.json(
          { error: "Run is taking longer than expected — still processing; check runs shortly." },
          504,
        );
      }
      throw err; // genuine swarm error → app.onError → 500
    } finally {
      if (timer) clearTimeout(timer);
    }
  });

  // Real live quotes (Finnhub). Fails soft to an empty list.
  app.get("/api/quotes", async (c) => {
    const symbols = parseSymbols(c.req.query("symbols"), 20);
    const quotes = symbols.length === 0 ? [] : await getQuotes(symbols);
    return c.json(checked(quotesResponseSchema, { quotes }, "GET /api/quotes"));
  });

  // Real company news (Finnhub). Fails soft to an empty list.
  app.get("/api/news", async (c) => {
    const symbols = parseSymbols(c.req.query("symbols"), 10);
    const news = symbols.length === 0 ? [] : await getNewsForSymbols(symbols);
    return c.json(checked(newsResponseSchema, { news }, "GET /api/news"));
  });

  app.post("/api/feedback", async (c) => {
    const parsed = feedbackInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Invalid feedback", details: parsed.error.flatten() }, 400);
    }
    // The runId must reference a persisted run (FK). Surface a clean 404 rather
    // than an opaque 500 when it doesn't exist. Feedback is only useful when it
    // is durably stored, so a dead database is an honest 503 — never a fake 201.
    try {
      const existing = await getRun(parsed.data.runId);
      if (!existing) {
        return c.json({ error: "Unknown runId — feedback must reference an existing run" }, 404);
      }
      const feedback = await saveFeedback(parsed.data);
      return c.json(checked(feedbackSchema, feedback, "POST /api/feedback"), 201);
    } catch (err) {
      logger.warn("feedback.save_failed", { runId: parsed.data.runId, error: String(err) });
      return c.json({ error: "Feedback storage unavailable — is the database running?" }, 503);
    }
  });

  // ---- Preference pool -----------------------------------------------------

  // Current pool. `loadPool` never throws — it falls back to the in-process
  // memory copy (or an epoch-stamped empty pool) and reports `persisted: false`
  // so the UI can warn instead of silently showing a blank list.
  app.get("/api/pool", async (c) => {
    const { pool, persisted } = await loadPool();
    return c.json(checked(poolResponseSchema, { ...pool, persisted }, "GET /api/pool"));
  });

  // Replace the curated halves (pinned / fields / maxSymbols). Leaves discovered
  // untouched. The merged pool always takes effect for the session (in-memory);
  // `persisted` tells the client whether it also reached the database.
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
    return c.json(checked(poolResponseSchema, next, "PUT /api/pool"));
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
      return { ...current, discovered: capDiscovered([...current.discovered, ...fresh]) };
    });
    return c.json(checked(poolResponseSchema, next, "POST /api/pool/discover"));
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
    return c.json(checked(poolResponseSchema, next, "PATCH /api/pool/discovered"));
  });

  // ---- Time-series candles -------------------------------------------------

  // Daily OHLCV for the given symbols. Each series fails soft to a synthetic
  // stand-in, so the response always covers every requested symbol.
  app.get("/api/candles", async (c) => {
    const symbols = parseSymbols(c.req.query("symbols"), 20);
    const range = candleRangeSchema.catch("3m").parse(c.req.query("range"));
    const days = CANDLE_RANGE_DAYS[range];
    // Bound concurrency — Alpha Vantage's free tier is ~25 requests/day, so
    // firing all 20 symbols at once would burst the daily quota in one request.
    const series = await mapLimit(symbols, CANDLE_FETCH_CONCURRENCY, (s) =>
      getCandleSeries(s, days),
    );
    return c.json(checked(candlesResponseSchema, { series }, "GET /api/candles"));
  });

  return app;
}

/**
 * Serializes pool mutations. The pool is a single global record edited via a
 * read-modify-write (`mergeAndSavePool`); without serialization two overlapping
 * mutations both read the same baseline and the second write clobbers the first
 * (a lost update). The worst case is `/api/pool/discover`, whose mutate awaits a
 * multi-second LLM call between read and write. This in-process promise chain is
 * the right weight for a single-process, single-user app; a multi-process
 * deployment would need a DB transaction with `SELECT … FOR UPDATE` instead.
 */
let poolMutationChain: Promise<unknown> = Promise.resolve();
function withPoolLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = poolMutationChain.then(fn, fn);
  // Keep the chain alive regardless of this run's outcome (swallow settle).
  poolMutationChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * Apply a mutation to the current pool, stamp `updatedAt`, and persist it.
 * The next pool is always returned (held in process memory even when the DB is
 * down) together with `persisted`, so clients can distinguish "Saved" from
 * "kept for this session only". The whole read-modify-write runs under
 * `withPoolLock` so concurrent edits can't lose updates.
 */
function mergeAndSavePool(mutate: (current: Pool) => Pool | Promise<Pool>): Promise<PoolResponse> {
  return withPoolLock(async () => {
    const { pool: current } = await loadPool();
    const next: Pool = { ...(await mutate(current)), updatedAt: new Date().toISOString() };
    const persisted = await savePool(next);
    return { ...next, persisted };
  });
}

/**
 * Enforce the schema's 200-entry cap on `discovered`, evicting the oldest
 * unapproved entries first — approved discoveries feed the run scope and must
 * not vanish just because the user kept clicking Discover. If the cap is still
 * exceeded by approved entries alone, the oldest approved ones are trimmed, but
 * that case is logged so the loss isn't silent (the UI can then explain it).
 */
function capDiscovered(merged: DiscoveredSymbol[], max = 200): DiscoveredSymbol[] {
  let toDrop = merged.length - max;
  if (toDrop <= 0) return merged;
  const kept = merged.filter((d) => {
    if (toDrop > 0 && !d.approved) {
      toDrop--;
      return false;
    }
    return true;
  });
  if (kept.length > max) {
    // More than `max` *approved* discoveries — we must drop user-vetted symbols.
    logger.warn("pool.discovered_cap_evicted_approved", {
      cap: max,
      approved: kept.length,
      dropped: kept.length - max,
    });
    return kept.slice(-max);
  }
  return kept;
}

export type AppType = ReturnType<typeof createApp>;
