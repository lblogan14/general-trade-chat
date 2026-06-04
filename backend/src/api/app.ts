import { feedbackInputSchema, triggerRunInputSchema } from "@gtas/shared";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { getRun, listRuns, saveFeedback, saveRun } from "../persistence/repositories.js";
import { runSwarm } from "../swarm/run.js";

const VERSION = "0.0.0";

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
    const limit = Number(c.req.query("limit") ?? 20);
    const runs = await listRuns(Number.isFinite(limit) ? limit : 20);
    return c.json({ runs });
  });

  app.get("/api/runs/:id", async (c) => {
    const run = await getRun(c.req.param("id"));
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
    await saveRun(run);
    return c.json(run, 201);
  });

  app.post("/api/feedback", async (c) => {
    const parsed = feedbackInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Invalid feedback", details: parsed.error.flatten() }, 400);
    }
    const feedback = await saveFeedback(parsed.data);
    return c.json(feedback, 201);
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;
