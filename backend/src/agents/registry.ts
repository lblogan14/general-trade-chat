import { searchAgent } from "./search.js";
import { socialAgent } from "./social.js";
import { technicalAgent } from "./technical.js";
import type { Agent } from "./types.js";

/**
 * The active swarm roster. To add an agent: implement {@link Agent} and add it
 * here. The graph builds one node per entry and the synthesis layer aggregates
 * their signals generically — no other file needs to change.
 */
export const agents: readonly Agent[] = [technicalAgent, socialAgent, searchAgent];

export type { Agent } from "./types.js";
export { searchAgent, socialAgent, technicalAgent };
