import { z } from "zod";
import { decisionEntrySchema } from "./decision.js";
import { newsItemSchema } from "./news.js";
import {
  dailyAllowanceSchema,
  equityPointSchema,
  portfolioSummarySchema,
  positionSchema,
} from "./portfolio.js";
import { predictionSchema, predictionStatsSchema } from "./prediction.js";
import { recommendationRunSchema } from "./recommendation.js";
import { userDecisionSchema } from "./userDecision.js";

/**
 * Everything the control-center dashboard needs in a single payload. The future
 * `GET /api/dashboard` returns this; the frontend currently builds it from the
 * mock-data layer so the UI can be developed and reviewed before the backend
 * paper-trading engine exists.
 */
export const dashboardSnapshotSchema = z.object({
  generatedAt: z.string().datetime(),
  /**
   * Whether `latestRun` is a real persisted swarm run ("live") or locally
   * fabricated demo data ("mock"). The UI must disclose mock content and
   * disable actions that require a persisted run (e.g. feedback).
   */
  source: z.enum(["live", "mock"]),
  /** Top KPI strip. */
  summary: portfolioSummarySchema,
  /** Daily virtual trading capital meter. */
  allowance: dailyAllowanceSchema,
  /** Equity / P&L curve (with benchmark for alpha). */
  equitySeries: z.array(equityPointSchema),
  /** Open simulated positions. */
  positions: z.array(positionSchema),
  /** Prediction accuracy, overall + per agent. */
  predictionStats: predictionStatsSchema,
  /** Recent predictions (graded + pending). */
  predictions: z.array(predictionSchema),
  /** The swarm's daily decision journal, newest first. */
  decisions: z.array(decisionEntrySchema),
  /** The user's own decision history (follow/watch/dismiss) — historical user data. */
  userDecisions: z.array(userDecisionSchema),
  /** Collected news + social items backing the analysis. */
  news: z.array(newsItemSchema),
  /** The most recent swarm run (the live recommendations). */
  latestRun: recommendationRunSchema,
});
export type DashboardSnapshot = z.infer<typeof dashboardSnapshotSchema>;
