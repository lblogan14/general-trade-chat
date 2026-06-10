import { isStubMode } from "../env.js";
import { analyzeWithLLM, COMMON_GUARDRAILS } from "./live.js";
import { stubSignal } from "./stub.js";
import type { Agent } from "./types.js";

/**
 * Technical Analysis Agent — historical price + technical indicators → signal.
 *
 * In live mode this is where you'd fetch OHLCV from Alpha Vantage / Finnhub (or
 * compute indicators locally) and pass them in the prompt. For the skeleton it
 * reasons from the symbol/horizon alone.
 */
export const technicalAgent: Agent = {
  kind: "technical",
  description:
    "Analyzes price action and technical indicators (trend, momentum, support/resistance) to produce a directional signal.",
  async analyze(ctx) {
    if (isStubMode) return stubSignal("technical", ctx);

    return analyzeWithLLM("technical", ctx, {
      system: `${COMMON_GUARDRAILS} You are the TECHNICAL ANALYSIS agent. Reason about trend, momentum, volatility and key levels.`,
      user: `Symbol: ${ctx.symbol}\nTime horizon: ${ctx.scope.timeHorizon}\nStrategies in scope: ${ctx.scope.strategies.join(", ") || "none specified"}\n\nGive your technical read as a structured signal.`,
    });
  },
};
