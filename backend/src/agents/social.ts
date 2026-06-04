import { isStubMode } from "../env.js";
import { analyzeWithLLM, COMMON_GUARDRAILS } from "./live.js";
import { stubSignal } from "./stub.js";
import type { Agent } from "./types.js";

/**
 * Social Gathering Agent — social media sentiment + news → market sentiment signal.
 *
 * In live mode, fetch Finnhub/EODHD social + news sentiment for the symbol and
 * pass it in the prompt. Beware over-weighting the latest headline (the bear
 * case is the synthesis layer's counterbalance).
 */
export const socialAgent: Agent = {
  kind: "social",
  description:
    "Gauges crowd sentiment from social media and news flow to produce a sentiment-driven directional signal.",
  async analyze(ctx) {
    if (isStubMode) return stubSignal("social", ctx);

    return analyzeWithLLM("social", ctx, {
      system: `${COMMON_GUARDRAILS} You are the SOCIAL SENTIMENT agent. Reason about crowd positioning, news tone, and sentiment momentum. Discount stale or single-headline noise.`,
      user: `Symbol: ${ctx.symbol}\nTime horizon: ${ctx.scope.timeHorizon}\n\nGive your sentiment read as a structured signal.`,
    });
  },
};
