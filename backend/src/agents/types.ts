import type { AgentKind, AgentSignal, Direction, Scope } from "@gtas/shared";
import { z } from "zod";

/** Everything an agent needs to analyze a single symbol on a run. */
export interface AgentContext {
  symbol: string;
  scope: Scope;
}

/**
 * The stable agent interface. A new agent implements this and registers itself —
 * nothing in the swarm graph or synthesis layer needs to change (extensibility).
 */
export interface Agent {
  kind: AgentKind;
  /** Human-readable description, also used as the system framing in live mode. */
  description: string;
  analyze(ctx: AgentContext): Promise<AgentSignal>;
}

/**
 * The "core" an LLM is asked to produce. The runtime decorates it with `agent`,
 * `symbol`, and `generatedAt` to form a full {@link AgentSignal}. Kept separate
 * so structured-output schemas stay small and provider-friendly.
 */
export const signalCoreSchema = z.object({
  direction: z.enum(["long", "short", "neutral"]),
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
  evidence: z
    .array(
      z.object({
        claim: z.string(),
        source: z.string().optional(),
        observedAt: z.string().optional(),
      }),
    )
    .default([]),
});
export type SignalCore = z.infer<typeof signalCoreSchema>;

export type { AgentKind, AgentSignal, Direction };
