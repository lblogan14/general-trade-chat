import { z } from "zod";
import { actionSchema } from "./recommendation.js";

/**
 * What the user chose to do with a recommendation. This is the explicit,
 * per-call human action — distinct from the swarm's own DecisionEntry. Captured
 * daily and fed back as historical user data to personalize future runs (does
 * the user tend to follow high-conviction calls? ignore the search agent? etc.).
 */
export const userActionSchema = z.enum(["followed", "adjusted", "watchlist", "dismissed"]);
export type UserAction = z.infer<typeof userActionSchema>;

export const userOutcomeSchema = z.enum(["pending", "win", "loss"]);
export type UserOutcome = z.infer<typeof userOutcomeSchema>;

export const userDecisionSchema = z.object({
  id: z.string(),
  date: z.string(),
  timestamp: z.string().datetime(),
  runId: z.string().uuid(),
  symbol: z.string(),
  /** What the swarm recommended. */
  recommendedAction: actionSchema,
  /** What the user actually did about it. */
  userAction: userActionSchema,
  /** Optional thumbs rating the user attached. */
  rating: z.enum(["up", "down"]).optional(),
  note: z.string().max(2000).optional(),
  /** Outcome once the position resolves (for followed/adjusted decisions). */
  outcome: userOutcomeSchema.default("pending"),
  realizedPnl: z.number().optional(),
});
export type UserDecision = z.infer<typeof userDecisionSchema>;
