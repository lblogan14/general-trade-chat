import { searchAgent } from "./search.js";
import { socialAgent } from "./social.js";
import { technicalAgent } from "./technical.js";

/**
 * The active swarm roster. To add an agent: implement {@link Agent}, export it
 * here, then wire one node + a START→node→synthesize edge pair in
 * `swarm/graph.ts`. The synthesis layer aggregates signals generically, so it
 * never needs to change.
 */
export type { Agent } from "./types.js";
export { searchAgent, socialAgent, technicalAgent };
