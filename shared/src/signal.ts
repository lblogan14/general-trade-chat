import { z } from "zod";

/**
 * Stable identifier for each agent kind. Adding a new agent means adding a
 * value here — the synthesis layer consumes signals generically and does NOT
 * need to change (extensibility requirement).
 */
export const agentKindSchema = z.enum(["technical", "social", "search"]);
export type AgentKind = z.infer<typeof agentKindSchema>;

/** Directional view an agent (or the swarm) takes on a symbol. */
export const directionSchema = z.enum(["long", "short", "neutral"]);
export type Direction = z.infer<typeof directionSchema>;

/**
 * A single piece of evidence backing a signal. Every quantitative claim should
 * carry a source and timestamp — this is the anti-hallucination / anti-look-ahead
 * discipline (claims must be attributable and point-in-time).
 */
export const evidenceSchema = z.object({
  claim: z.string().min(1),
  source: z.string().optional(),
  /**
   * Human-readable "as of" date for the underlying datum, as reported by the
   * source/LLM (e.g. "2026-06-03" or "Q1 earnings call"). Not a strict system
   * timestamp — that's `generatedAt`, which stays ISO-8601.
   */
  observedAt: z.string().optional(),
});
export type Evidence = z.infer<typeof evidenceSchema>;

/**
 * THE stable agent output contract. Every agent — current or future — emits
 * exactly this shape. The synthesis layer aggregates a list of these.
 */
export const agentSignalSchema = z.object({
  agent: agentKindSchema,
  symbol: z.string().min(1),
  direction: directionSchema,
  /** Agent's self-reported confidence, 0..1. Drives confidence-weighted aggregation. */
  confidence: z.number().min(0).max(1),
  /** One or two sentences — NOT a dump. */
  rationale: z.string().min(1),
  evidence: z.array(evidenceSchema).default([]),
  /** ISO-8601 timestamp the signal was produced. */
  generatedAt: z.string().datetime(),
});
export type AgentSignal = z.infer<typeof agentSignalSchema>;
