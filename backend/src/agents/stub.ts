import type { AgentKind, AgentSignal, Direction } from "@gtas/shared";
import type { AgentContext } from "./types.js";

/** Deterministic string hash (FNV-1a-ish) so stub output is stable per input. */
function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const DIRECTIONS: Direction[] = ["long", "short", "neutral"];

/**
 * Produce a deterministic mock signal. Used in AGENT_MODE=stub so the entire
 * pipeline (and CI) runs end-to-end with no API keys or network. Output varies
 * by agent + symbol so synthesis has something realistic to aggregate.
 */
export function stubSignal(kind: AgentKind, ctx: AgentContext): AgentSignal {
  const seed = hash(`${kind}:${ctx.symbol}:${ctx.scope.timeHorizon}`);
  const direction = DIRECTIONS[seed % 3] as Direction;
  const confidence = 0.5 + ((seed >> 3) % 50) / 100; // 0.50 .. 0.99

  return {
    agent: kind,
    symbol: ctx.symbol,
    direction,
    confidence: Number(confidence.toFixed(2)),
    rationale: `[stub] ${kind} agent's deterministic ${direction} read on ${ctx.symbol} for a ${ctx.scope.timeHorizon} horizon.`,
    evidence: [
      {
        claim: `Stubbed ${kind} evidence for ${ctx.symbol}.`,
        source: "stub",
        observedAt: "1970-01-01T00:00:00.000Z",
      },
    ],
    // Fixed timestamp so the full signal (not just direction/confidence) is
    // deterministic per input in stub mode.
    generatedAt: "1970-01-01T00:00:00.000Z",
  };
}
