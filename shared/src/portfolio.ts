import { z } from "zod";
import { actionSchema } from "./recommendation.js";

/**
 * Paper-trading domain. The system never touches real money — it simulates
 * "executing" recommendations against virtual capital so users can see how the
 * swarm's calls would have performed.
 */

/** A simulated open position opened from a recommendation. */
export const positionSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  /** Long if quantity > 0, short if < 0. */
  quantity: z.number(),
  avgEntryPrice: z.number(),
  currentPrice: z.number(),
  marketValue: z.number(),
  unrealizedPnl: z.number(),
  unrealizedPnlPct: z.number(),
  /** Which action/run opened it (links back to the recommendation). */
  openedFromAction: actionSchema,
  openedAt: z.string().datetime(),
  runId: z.string().uuid().optional(),
});
export type Position = z.infer<typeof positionSchema>;

/**
 * The user's daily trading capital ("allowance") — a virtual budget the swarm
 * may allocate across recommendations each day, used to size positions.
 */
export const dailyAllowanceSchema = z.object({
  date: z.string(),
  /** Total virtual capital allowed to be deployed today. */
  limit: z.number(),
  /** How much has been allocated to simulated positions today. */
  used: z.number(),
  remaining: z.number(),
});
export type DailyAllowance = z.infer<typeof dailyAllowanceSchema>;

/** One point on the equity / P&L time series. */
export const equityPointSchema = z.object({
  date: z.string(),
  equity: z.number(),
  realizedPnl: z.number(),
  unrealizedPnl: z.number(),
  /** Benchmark equity (e.g. buy-and-hold SPY) for alpha comparison. */
  benchmarkEquity: z.number().optional(),
});
export type EquityPoint = z.infer<typeof equityPointSchema>;

/** Top-of-dashboard KPI snapshot. */
export const portfolioSummarySchema = z.object({
  equity: z.number(),
  cashAvailable: z.number(),
  totalPnl: z.number(),
  totalPnlPct: z.number(),
  dayPnl: z.number(),
  dayPnlPct: z.number(),
  /** Realized win rate 0..1 over closed positions. */
  winRate: z.number().min(0).max(1),
  openPositions: z.number().int().nonnegative(),
  /** Cumulative return above the benchmark, in percentage points. */
  alphaPct: z.number().optional(),
});
export type PortfolioSummary = z.infer<typeof portfolioSummarySchema>;
