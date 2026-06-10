import { describe, expect, it } from "vitest";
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

  it("GET /api/pool fails soft to an empty pool with no DB", async () => {
    const res = await app.request("/api/pool");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { pinned: unknown[]; fields: unknown[] };
    expect(Array.isArray(body.pinned)).toBe(true);
    expect(Array.isArray(body.fields)).toBe(true);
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
});
