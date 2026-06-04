import type { AgentKind, AgentSignal } from "@gtas/shared";
import { agentSignalSchema } from "@gtas/shared";
import type { ModelTier } from "../llm/provider.js";
import { getChatModel } from "../llm/provider.js";
import { type AgentContext, type SignalCore, signalCoreSchema } from "./types.js";

/**
 * Shared live-mode path: ask the configured LLM to return a structured
 * {@link SignalCore}, then decorate it into a full {@link AgentSignal}.
 *
 * Structured output is enforced via `withStructuredOutput(zodSchema)` so the
 * model is forced to return valid JSON matching our contract (the model retries
 * on mismatch at the provider layer).
 */
export async function analyzeWithLLM(
  kind: AgentKind,
  ctx: AgentContext,
  prompt: { system: string; user: string },
  tier: ModelTier = "fast",
): Promise<AgentSignal> {
  const model = await getChatModel({ tier });
  const structured = model.withStructuredOutput<SignalCore>(signalCoreSchema, {
    name: "trading_signal",
  });

  const core = await structured.invoke([
    { role: "system", content: prompt.system },
    { role: "user", content: prompt.user },
  ]);

  // Validate the assembled signal against the shared contract before returning,
  // so a provider returning out-of-range/empty fields fails loudly (the run
  // records the error) rather than leaking bad data downstream.
  return agentSignalSchema.parse({
    agent: kind,
    symbol: ctx.symbol,
    direction: core.direction,
    confidence: core.confidence,
    rationale: core.rationale,
    evidence: core.evidence,
    generatedAt: new Date().toISOString(),
  });
}

/** Shared framing appended to every agent's system prompt. */
export const COMMON_GUARDRAILS = [
  "You are one specialist in a swarm of trading-analysis agents.",
  "Output ONLY your own perspective; do not pretend to cover other angles.",
  "Be concise. Every quantitative claim must be attributable and point-in-time —",
  "never use information that would not have been available at the analysis moment.",
  "Confidence must reflect genuine uncertainty; do not anchor at extremes.",
].join(" ");
