import { isStubMode } from "../env.js";
import { analyzeWithLLM, COMMON_GUARDRAILS } from "./live.js";
import { stubSignal } from "./stub.js";
import type { Agent } from "./types.js";

/**
 * Search Agent — research on market trends, macro/economic indicators, and
 * related context → fundamentals/macro-aware signal.
 *
 * In live mode with LLM_PROVIDER=gemini and ENABLE_GOOGLE_SEARCH=true, wire the
 * Gemini Google Search grounding tool here so claims are backed by fresh,
 * citable sources. (Grounding + structured output can conflict on some Gemini
 * versions — verify per model before relying on both together.)
 */
export const searchAgent: Agent = {
  kind: "search",
  description:
    "Researches market trends, macro indicators, and catalysts to produce a context-aware directional signal.",
  async analyze(ctx) {
    if (isStubMode) return stubSignal("search", ctx);

    // No search/grounding tool is wired yet (see header note), so never prompt
    // for web citations — the model would fabricate URLs that the UI then
    // presents as evidence. Re-introduce the ENABLE_GOOGLE_SEARCH branch once
    // the Gemini grounding tool is actually attached in analyzeWithLLM.
    const grounding =
      "Reason from your own knowledge; flag where fresh data would change the call. Do not invent URLs or cite sources you cannot verify.";

    return analyzeWithLLM(
      "search",
      ctx,
      {
        system: `${COMMON_GUARDRAILS} You are the RESEARCH/SEARCH agent. ${grounding}`,
        user: `Symbol: ${ctx.symbol}\nAsset classes: ${ctx.scope.assetClasses.join(", ")}\nTime horizon: ${ctx.scope.timeHorizon}\n\nGive your research-driven read as a structured signal.`,
      },
      // Research benefits from the stronger model.
      "deep",
    );
  },
};
