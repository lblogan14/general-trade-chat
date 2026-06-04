import type { Action, AgentSignal, Recommendation, Scope, TimeHorizon } from "@gtas/shared";
import { DISCLAIMER } from "@gtas/shared";
import { z } from "zod";
import { isStubMode } from "../env.js";
import { getChatModel } from "../llm/provider.js";

const DIRECTION_SCORE = { long: 1, short: -1, neutral: 0 } as const;

interface Aggregate {
  /** Confidence-weighted net direction in [-1, 1]. */
  net: number;
  conviction: number;
  agreement: Recommendation["agentAgreement"];
  action: Action;
}

/**
 * Pure, deterministic aggregation of agent signals. This is the transparent
 * "confidence-weighted vote" — a learned aggregator can replace it later once
 * there's labeled outcome history, without changing callers.
 */
export function aggregate(signals: AgentSignal[]): Aggregate {
  if (signals.length === 0) {
    return { net: 0, conviction: 0, agreement: "split", action: "hold" };
  }

  const weightSum = signals.reduce((s, x) => s + x.confidence, 0) || 1;
  const net =
    signals.reduce((s, x) => s + DIRECTION_SCORE[x.direction] * x.confidence, 0) / weightSum;

  const longs = signals.filter((s) => s.direction === "long").length;
  const shorts = signals.filter((s) => s.direction === "short").length;
  const neutrals = signals.length - longs - shorts;

  let agreement: Recommendation["agentAgreement"];
  const top = Math.max(longs, shorts, neutrals);
  if (top === signals.length) agreement = "unanimous";
  else if (longs > 0 && shorts > 0 && longs === shorts) agreement = "contested";
  else if (top >= Math.ceil((signals.length * 2) / 3)) agreement = "majority";
  else agreement = "split";

  return { net, conviction: Math.abs(net), agreement, action: actionFromNet(net) };
}

function actionFromNet(net: number): Action {
  if (net >= 0.5) return "buy";
  if (net >= 0.15) return "accumulate";
  if (net > -0.15) return "hold";
  if (net > -0.5) return "reduce";
  return "sell";
}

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

  return {
    symbol,
    action: agg.action,
    conviction: Number(agg.conviction.toFixed(2)),
    summary: thesis.summary,
    keyDrivers: thesis.keyDrivers,
    risks: thesis.risks,
    timeHorizon: scope.timeHorizon,
    agentAgreement: agg.agreement,
    signals,
  };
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
  const structured = model.withStructuredOutput<Thesis>(thesisSchema, {
    name: "thesis",
  });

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

  return result;
}

export { DISCLAIMER };
