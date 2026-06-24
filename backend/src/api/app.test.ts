import { POOL_EPOCH } from "@gtas/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { resetPoolMemory } from "../persistence/pool-repo.js";
import { createApp } from "./app.js";

describe("api app", () => {
  const app = createApp();

  it("GET /api/health reports ok and the agent mode", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; agentMode: string };
    expect(body.status).toBe("ok");
    expect(["stub", "live"]).toContain(body.agentMode);
  });

  it("POST /api/runs rejects an invalid scope", async () => {
    const res = await app.request("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scope: { symbols: [] } }),
    });
    expect(res.status).toBe(400);
  });

  it("POST /api/feedback rejects an invalid payload", async () => {
    const res = await app.request("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rating: "meh" }),
    });
    expect(res.status).toBe(400);
  });

  it("GET /api/runs fails soft to an empty page with no DB", async () => {
    const res = await app.request("/api/runs");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { runs: unknown[] };
    expect(body.runs).toEqual([]);
  });

  it("POST /api/runs accepts an empty body (scope falls back to the pool)", async () => {
    const res = await app.request("/api/runs", { method: "POST" });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { scope: { symbols: string[] } };
    expect(body.scope.symbols.length).toBeGreaterThan(0);
  });

  it("PUT /api/pool rejects an out-of-range maxSymbols", async () => {
    const res = await app.request("/api/pool", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ maxSymbols: 9999 }),
    });
    expect(res.status).toBe(400);
  });

  it("GET /api/candles returns a series per requested symbol", async () => {
    const res = await app.request("/api/candles?symbols=FAKE,TEST&range=1m");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { series: { symbol: string }[] };
    expect(body.series.map((s) => s.symbol).sort()).toEqual(["FAKE", "TEST"]);
  });

  describe("pool round trip without a database", () => {
    beforeEach(() => resetPoolMemory());

    it("GET /api/pool with nothing saved returns the epoch-stamped empty pool", async () => {
      const res = await app.request("/api/pool");
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        pinned: unknown[];
        updatedAt: string;
        persisted: boolean;
      };
      expect(body.pinned).toEqual([]);
      // The fabricated stamp must never look "newer" than a client's edits.
      expect(body.updatedAt).toBe(POOL_EPOCH);
      expect(body.persisted).toBe(false);
    });

    it("PUT /api/pool keeps the edit readable and reports persisted=false", async () => {
      const put = await app.request("/api/pool", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pinned: [{ symbol: "AAPL", assetClass: "equity" }] }),
      });
      expect(put.status).toBe(200);
      const saved = (await put.json()) as {
        pinned: { symbol: string }[];
        persisted: boolean;
      };
      expect(saved.pinned.map((p) => p.symbol)).toEqual(["AAPL"]);
      expect(saved.persisted).toBe(false);

      // Regression: a follow-up read must not come back blank (the saved pool
      // is served from process memory while the DB is unreachable).
      const get = await app.request("/api/pool");
      const pool = (await get.json()) as { pinned: { symbol: string }[]; persisted: boolean };
      expect(pool.pinned.map((p) => p.symbol)).toEqual(["AAPL"]);
      expect(pool.persisted).toBe(false);
    });
  });
});
