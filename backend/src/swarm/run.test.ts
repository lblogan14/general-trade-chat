import type { Scope } from "@gtas/shared";
import { describe, expect, it } from "vitest";
import { runSwarm } from "./run.js";

// These run in AGENT_MODE=stub (the default), so no API keys, network, or DB.

const scope: Scope = {
  symbols: ["AAPL", "BTC-USD"],
  assetClasses: ["equity", "crypto"],
  strategies: ["momentum"],
  timeHorizon: "swing",
};

describe("runSwarm (stub mode)", () => {
  it("produces one recommendation per symbol", async () => {
    const run = await runSwarm(scope);
    expect(run.status).toBe("completed");
    expect(run.recommendations).toHaveLength(scope.symbols.length);
  });

  it("each recommendation aggregates all three agent signals", async () => {
    const run = await runSwarm({ ...scope, symbols: ["AAPL"] });
    const rec = run.recommendations[0];
    expect(rec).toBeDefined();
    expect(rec?.signals.map((s) => s.agent).sort()).toEqual(["search", "social", "technical"]);
  });

  it("is deterministic in stub mode", async () => {
    const a = await runSwarm({ ...scope, symbols: ["AAPL"] });
    const b = await runSwarm({ ...scope, symbols: ["AAPL"] });
    expect(a.recommendations[0]?.action).toBe(b.recommendations[0]?.action);
  });
});
