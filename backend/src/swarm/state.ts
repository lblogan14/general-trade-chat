import type { AgentSignal, Recommendation, Scope } from "@gtas/shared";
import { Annotation } from "@langchain/langgraph";

/**
 * Shared graph state for ONE symbol. Agent nodes fan out and append to
 * `signals` (concat reducer); the synthesis node reads them and writes the
 * single `recommendation`. All cross-node coordination flows through here —
 * workers never talk to each other directly.
 */
export const SwarmState = Annotation.Root({
  symbol: Annotation<string>(),
  scope: Annotation<Scope>(),
  signals: Annotation<AgentSignal[]>({
    reducer: (current, incoming) => current.concat(incoming),
    default: () => [],
  }),
  recommendation: Annotation<Recommendation | null>({
    reducer: (_current, incoming) => incoming,
    default: () => null,
  }),
});

export type SwarmStateType = typeof SwarmState.State;
