import type { Action, Recommendation } from "./recommendation.js";
import type { AgentSignal, Direction } from "./signal.js";

/**
 * Synthesis primitives — the SINGLE source of truth for turning agent signals
 * into a verdict. Imported by the backend synthesis node, the frontend mock
 * generator, and the Agent Swarm panel so the three can never drift.
 */

export const DIRECTION_SCORE: Record<Direction, number> = { long: 1, short: -1, neutral: 0 };

/** Map a confidence-weighted net direction in [-1, 1] to an action. */
export function actionFromNet(net: number): Action {
  if (net >= 0.5) return "buy";
  if (net >= 0.15) return "accumulate";
  if (net > -0.15) return "hold";
  if (net > -0.5) return "reduce";
  return "sell";
}

export type AgentAgreement = Recommendation["agentAgreement"];

/**
 * Classify how much the agents agree. Opposing directions (any long + any short)
 * is always "contested"; otherwise a strict majority of one bucket is "majority",
 * full agreement is "unanimous", and anything weaker is "split".
 */
export function agreementOf(signals: Pick<AgentSignal, "direction">[]): AgentAgreement {
  if (signals.length === 0) return "split";
  const longs = signals.filter((s) => s.direction === "long").length;
  const shorts = signals.filter((s) => s.direction === "short").length;
  const neutrals = signals.length - longs - shorts;
  if (longs > 0 && shorts > 0) return "contested";
  const top = Math.max(longs, shorts, neutrals);
  if (top === signals.length) return "unanimous";
  if (top > signals.length / 2) return "majority";
  return "split";
}

export interface Aggregate {
  /** Confidence-weighted net direction in [-1, 1]. */
  net: number;
  /** Absolute conviction in [0, 1]. */
  conviction: number;
  agreement: AgentAgreement;
  action: Action;
}

/** Deterministic confidence-weighted aggregation of agent signals. */
export function aggregate(signals: Pick<AgentSignal, "direction" | "confidence">[]): Aggregate {
  if (signals.length === 0) {
    return { net: 0, conviction: 0, agreement: "split", action: "hold" };
  }
  const weight = signals.reduce((s, x) => s + x.confidence, 0) || 1;
  const net = signals.reduce((s, x) => s + DIRECTION_SCORE[x.direction] * x.confidence, 0) / weight;
  return {
    net,
    conviction: Math.abs(net),
    agreement: agreementOf(signals),
    action: actionFromNet(net),
  };
}
