import type { AgentSignal } from "@gtas/shared";
import { describe, expect, it } from "vitest";
import { aggregate } from "./synthesis.js";

function signal(
  agent: AgentSignal["agent"],
  direction: AgentSignal["direction"],
  confidence: number,
): AgentSignal {
  return {
    agent,
    symbol: "TEST",
    direction,
    confidence,
    rationale: "x",
    evidence: [],
    generatedAt: "1970-01-01T00:00:00.000Z",
  };
}

describe("aggregate", () => {
  it("returns hold/empty when there are no signals", () => {
    const agg = aggregate([]);
    expect(agg.action).toBe("hold");
    expect(agg.conviction).toBe(0);
  });

  it("calls strong unanimous longs a buy", () => {
    const agg = aggregate([
      signal("technical", "long", 0.9),
      signal("social", "long", 0.8),
      signal("search", "long", 0.85),
    ]);
    expect(agg.net).toBeGreaterThan(0.5);
    expect(agg.action).toBe("buy");
    expect(agg.agreement).toBe("unanimous");
  });

  it("flags equal long/short as contested and near-neutral", () => {
    const agg = aggregate([signal("technical", "long", 0.9), signal("social", "short", 0.9)]);
    expect(agg.agreement).toBe("contested");
    expect(Math.abs(agg.net)).toBeLessThan(0.15);
    expect(agg.action).toBe("hold");
  });

  it("weights by confidence", () => {
    const agg = aggregate([signal("technical", "long", 0.9), signal("social", "short", 0.1)]);
    expect(agg.net).toBeGreaterThan(0);
  });
});
