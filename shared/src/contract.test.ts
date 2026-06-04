import { describe, expect, it } from "vitest";
import { DISCLAIMER, recommendationSchema } from "./recommendation.js";
import { defaultScope, scopeSchema } from "./scope.js";

describe("shared contract", () => {
  it("default scope satisfies the scope schema", () => {
    expect(() => scopeSchema.parse(defaultScope)).not.toThrow();
  });

  it("recommendation requires a known action", () => {
    const result = recommendationSchema.safeParse({
      symbol: "AAPL",
      action: "teleport",
      conviction: 0.5,
      summary: "x",
      timeHorizon: "swing",
      agentAgreement: "majority",
    });
    expect(result.success).toBe(false);
  });

  it("exposes a non-empty disclaimer", () => {
    expect(DISCLAIMER.length).toBeGreaterThan(0);
  });
});
