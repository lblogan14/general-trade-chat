import type { AgentSignal, Recommendation, Scope, TimeHorizon } from "@gtas/shared";
import { type Aggregate, aggregate, recommendationSchema } from "@gtas/shared";
import { z } from "zod";
import { isStubMode } from "../env.js";
import { getChatModel } from "../llm/provider.js";

// Aggregation lives in the shared contract (single source of truth across
// backend synthesis, the mock generator, and the dashboard). Re-exported here
// for the existing unit tests and local callers.
export { aggregate };

/** Prose section produced by the synthesis LLM (or templated in stub mode). */
const thesisSchema = z.object({
  summary: z.string(),
  keyDrivers: z.array(z.string()).max(6),
  risks: z.array(z.string()).max(6),
});
type Thesis = z.infer<typeof thesisSchema>;

/**
 * Distill agent signals into ONE concise recommendation. Aggregation is always
 * deterministic; the narrative is LLM-written in live mode (reason → write,
 * never concatenate) and templated in stub mode.
 */
export async function synthesize(
  symbol: string,
  scope: Scope,
  signals: AgentSignal[],
): Promise<Recommendation> {
  const agg = aggregate(signals);
  const thesis = isStubMode
    ? templateThesis(symbol, agg, signals)
    : await writeThesis(symbol, scope.timeHorizon, agg, signals);

  return recommendationSchema.parse({
    symbol,
    action: agg.action,
    conviction: Number(agg.conviction.toFixed(2)),
    summary: thesis.summary,
    keyDrivers: thesis.keyDrivers,
    risks: thesis.risks,
    timeHorizon: scope.timeHorizon,
    agentAgreement: agg.agreement,
    signals,
  });
}

function templateThesis(symbol: string, agg: Aggregate, signals: AgentSignal[]): Thesis {
  return {
    summary: `[stub] Swarm leans ${agg.action.toUpperCase()} on ${symbol} (net ${agg.net.toFixed(2)}, ${agg.agreement} agreement across ${signals.length} agents).`,
    keyDrivers: signals
      .filter((s) => s.direction !== "neutral")
      .map((s) => `${s.agent}: ${s.rationale}`),
    risks: ["[stub] Disagreement and low-confidence signals would weaken this call."],
  };
}

async function writeThesis(
  symbol: string,
  horizon: TimeHorizon,
  agg: Aggregate,
  signals: AgentSignal[],
): Promise<Thesis> {
  const model = await getChatModel({ tier: "deep", temperature: 0.3 });
  // Let Zod infer the output type from the schema (no asserted generic) so the
  // schema and `Thesis` can't drift — matching the agent path and discover.ts.
  const structured = model.withStructuredOutput(thesisSchema, { name: "thesis" });

  const signalDump = signals
    .map((s) => `- ${s.agent} → ${s.direction} (conf ${s.confidence}): ${s.rationale}`)
    .join("\n");

  const result = await structured.invoke([
    {
      role: "system",
      content:
        "You are the portfolio-manager synthesis node of a trading agent swarm. Distill the agent signals into ONE concise, actionable thesis. Reason, then write — do not concatenate the agents. Surface disagreement honestly. 3-5 key drivers, 2-4 concrete risks (the counter-thesis).",
    },
    {
      role: "user",
      content: `Symbol: ${symbol}\nHorizon: ${horizon}\nDeterministic verdict: ${agg.action} (net ${agg.net.toFixed(2)}, ${agg.agreement} agreement).\n\nAgent signals:\n${signalDump}`,
    },
  ]);

  // Validate at the structured-output boundary (mirrors the agent path) so a
  // model that over-fills `risks`/`keyDrivers` is caught here, not only by the
  // outer recommendationSchema.parse.
  return thesisSchema.parse(result);
}
