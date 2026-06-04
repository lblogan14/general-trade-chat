import { feedbackInputSchema, triggerRunInputSchema } from "@gtas/shared";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import pkg from "../../package.json" with { type: "json" };
import { env } from "../env.js";
import { logger } from "../logger.js";
import { getRun, listRuns, saveFeedback, saveRun } from "../persistence/repositories.js";
import { runSwarm } from "../swarm/run.js";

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
    c.json({ status: "ok", agentMode: env.AGENT_MODE, version: VERSION } as const),
  );

  app.get("/api/runs", async (c) => {
    // Clamp limit to a sane window to avoid unbounded / non-positive pages.
    const raw = Number(c.req.query("limit") ?? 20);
    const limit = Math.min(Math.max(Math.trunc(Number.isFinite(raw) ? raw : 20), 1), 100);
    const runs = await listRuns(limit);
    return c.json({ runs });
  });

  app.get("/api/runs/:id", async (c) => {
    const id = uuidSchema.safeParse(c.req.param("id"));
    if (!id.success) return c.json({ error: "Invalid run id" }, 400);
    const run = await getRun(id.data);
    if (!run) return c.json({ error: "Run not found" }, 404);
    return c.json(run);
  });

  // Triggers a run synchronously. For heavy live runs, move this behind a job
  // queue (e.g. BullMQ) and return 202 with the run id to poll.
  app.post("/api/runs", async (c) => {
    const parsed = triggerRunInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Invalid scope", details: parsed.error.flatten() }, 400);
    }
    const run = await runSwarm(parsed.data.scope);
    // Persist best-effort: never discard a (potentially expensive) computed run
    // just because the database is unavailable.
    try {
      await saveRun(run);
    } catch (err) {
      logger.warn("run.persist_failed", { runId: run.id, error: String(err) });
    }
    return c.json(run, 201);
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
    return c.json(feedback, 201);
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;
