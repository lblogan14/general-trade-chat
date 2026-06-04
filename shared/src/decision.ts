import { z } from "zod";
import { actionSchema } from "./recommendation.js";
import { directionSchema } from "./signal.js";

/** Lifecycle of a simulated decision. */
export const decisionStatusSchema = z.enum(["open", "closed", "skipped"]);
export type DecisionStatus = z.infer<typeof decisionStatusSchema>;

/**
 * One entry in the daily decision journal: a recommendation the swarm produced,
 * how (or whether) it was acted on with virtual capital, and its outcome. This
 * is the "what did we decide today and why" audit trail.
 */
export const decisionEntrySchema = z.object({
  id: z.string(),
  runId: z.string().uuid(),
  date: z.string(),
  timestamp: z.string().datetime(),
  symbol: z.string(),
  action: actionSchema,
  direction: directionSchema,
  conviction: z.number().min(0).max(1),
  /** Virtual capital allocated to this decision (0 if skipped). */
  allocatedCapital: z.number().nonnegative(),
  status: decisionStatusSchema,
  /** Realized P&L once closed (absolute, virtual dollars). */
  realizedPnl: z.number().optional(),
  /** One-line rationale headline shown in the journal. */
  headline: z.string(),
});
export type DecisionEntry = z.infer<typeof decisionEntrySchema>;
