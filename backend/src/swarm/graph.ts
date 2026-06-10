import { END, START, StateGraph } from "@langchain/langgraph";
import { searchAgent, socialAgent, technicalAgent } from "../agents/registry.js";
import type { Agent } from "../agents/types.js";
import { SwarmState, type SwarmStateType } from "./state.js";
import { synthesize } from "./synthesis.js";

/** Wrap an agent so it reads the shared state and appends its signal. */
function agentNode(agent: Agent) {
  return async (state: SwarmStateType): Promise<Partial<SwarmStateType>> => {
    const signal = await agent.analyze({ symbol: state.symbol, scope: state.scope });
    return { signals: [signal] };
  };
}

/**
 * Build the per-symbol swarm graph:
 *
 *            ┌──> technical ──┐
 *   START ──>├──> social ─────┼──> synthesize ──> END
 *            └──> search ─────┘
 *
 * The three analyst nodes run in parallel (one superstep); `synthesize` runs
 * once after all of them complete and writes the single recommendation.
 *
 * To add an agent: add a node + a START→node→synthesize edge pair below and
 * register it in agents/registry.ts. The synthesis layer needs no change.
 */
export function buildSwarmGraph() {
  const workflow = new StateGraph(SwarmState)
    .addNode("technical", agentNode(technicalAgent))
    .addNode("social", agentNode(socialAgent))
    .addNode("search", agentNode(searchAgent))
    .addNode("synthesize", async (state: SwarmStateType): Promise<Partial<SwarmStateType>> => {
      const recommendation = await synthesize(state.symbol, state.scope, state.signals);
      return { recommendation };
    })
    .addEdge(START, "technical")
    .addEdge(START, "social")
    .addEdge(START, "search")
    .addEdge("technical", "synthesize")
    .addEdge("social", "synthesize")
    .addEdge("search", "synthesize")
    .addEdge("synthesize", END);

  return workflow.compile();
}

export type SwarmGraph = ReturnType<typeof buildSwarmGraph>;
