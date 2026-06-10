import { z } from "zod";
import { scopeSchema, timeHorizonSchema } from "./scope.js";
import { agentSignalSchema } from "./signal.js";

/**
 * The single actionable verdict the swarm commits to for a symbol. Note: this
 * beginner-focused system does not recommend short-selling, so there is no
 * "short" action (shorting is explained in the glossary as an advanced concept,
 * but the swarm only ever suggests long-side actions).
 */
export const actionSchema = z.enum(["buy", "accumulate", "hold", "reduce", "sell"]);
export type Action = z.infer<typeof actionSchema>;

/**
 * Standard disclaimer attached to every recommendation. Surfaced in the UI on
 * every card. Do not remove — this system produces research, not advice.
 */
export const DISCLAIMER =
  "This is an AI-generated research output for educational purposes only and is NOT financial advice. Markets are risky; do your own research.";

/**
 * The synthesized, concise, actionable recommendation for ONE symbol.
 * The synthesis layer distills agent signals into this — it does not concatenate.
 */
export const recommendationSchema = z.object({
  symbol: z.string().min(1),
  action: actionSchema,
  /** Overall conviction 0..1 (confidence-weighted across agents). */
  conviction: z.number().min(0).max(1),
  /** One-paragraph distilled thesis. */
  summary: z.string().min(1),
  /** 3-5 bullets — the strongest drivers behind the action. */
  keyDrivers: z.array(z.string()).max(6).default([]),
  /** Counter-thesis / what would invalidate this. */
  risks: z.array(z.string()).max(6).default([]),
  timeHorizon: timeHorizonSchema,
  /**
   * Disagreement among agents is signal, not noise — surfaced explicitly so the
   * user sees how contested the call is.
   */
  agentAgreement: z.enum(["unanimous", "majority", "split", "contested"]),
  /** The raw per-agent signals this recommendation was distilled from. */
  signals: z.array(agentSignalSchema).default([]),
});
export type Recommendation = z.infer<typeof recommendationSchema>;

/** Lifecycle status of a scheduled/triggered swarm run. */
export const runStatusSchema = z.enum(["pending", "running", "completed", "failed"]);
export type RunStatus = z.infer<typeof runStatusSchema>;

/** A full run of the swarm over a scope, producing one recommendation per symbol. */
export const recommendationRunSchema = z.object({
  id: z.string().uuid(),
  status: runStatusSchema,
  scope: scopeSchema,
  recommendations: z.array(recommendationSchema).default([]),
  /** Populated when status === "failed". */
  error: z.string().optional(),
  createdAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
});
export type RecommendationRun = z.infer<typeof recommendationRunSchema>;
