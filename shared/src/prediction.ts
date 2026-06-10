import { z } from "zod";
import { actionSchema } from "./recommendation.js";
import { timeHorizonSchema } from "./scope.js";
import { agentKindSchema, directionSchema } from "./signal.js";

/** Whether a past prediction has been graded against the market yet. */
export const predictionStatusSchema = z.enum(["pending", "correct", "incorrect", "partial"]);
export type PredictionStatus = z.infer<typeof predictionStatusSchema>;

/**
 * A recommendation, snapshotted at decision time, that will be graded once its
 * horizon elapses. This is the backbone of the feedback loop: prediction →
 * realized outcome → lesson.
 */
export const predictionSchema = z.object({
  id: z.string(),
  runId: z.string().uuid(),
  symbol: z.string(),
  action: actionSchema,
  direction: directionSchema,
  confidence: z.number().min(0).max(1),
  timeHorizon: timeHorizonSchema,
  predictedAt: z.string().datetime(),
  /** When the prediction can be graded. */
  resolvesAt: z.string().datetime(),
  status: predictionStatusSchema,
  /** Realized return over the horizon, once known (fraction, e.g. 0.034 = +3.4%). */
  realizedReturn: z.number().optional(),
  /** Return of the benchmark over the same window, for alpha. */
  benchmarkReturn: z.number().optional(),
});
export type Prediction = z.infer<typeof predictionSchema>;

/** Aggregate accuracy stats, overall and per agent. */
export const predictionStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  graded: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  /** correct / graded, 0..1. */
  accuracy: z.number().min(0).max(1),
  /** Average realized return on graded predictions (fraction). */
  avgReturn: z.number(),
  /** Per-agent hit rate, keyed by agent kind. */
  byAgent: z.array(
    z.object({
      agent: agentKindSchema,
      accuracy: z.number().min(0).max(1),
      graded: z.number().int().nonnegative(),
    }),
  ),
});
export type PredictionStats = z.infer<typeof predictionStatsSchema>;
