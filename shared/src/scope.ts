import { z } from "zod";

/**
 * Asset classes the system currently understands. Adding a class here is the
 * single place that constrains data sources and agent behavior.
 */
export const assetClassSchema = z.enum(["equity", "crypto"]);
export type AssetClass = z.infer<typeof assetClassSchema>;

/** Time horizon the recommendation should optimize for. */
export const timeHorizonSchema = z.enum(["intraday", "swing", "position", "long_term"]);
export type TimeHorizon = z.infer<typeof timeHorizonSchema>;

/**
 * User-defined scope. This is the top-level input that constrains every agent's
 * work on a given run (markets / asset classes / strategies / symbols).
 */
export const scopeSchema = z.object({
  /** Symbols/tickers to analyze, e.g. ["AAPL", "BTC-USD"]. */
  symbols: z.array(z.string().min(1)).min(1).max(50),
  /** Which asset classes are in play (used to pick data sources). */
  assetClasses: z.array(assetClassSchema).min(1),
  /**
   * Free-form strategy preferences / investor personas that bias the agents,
   * e.g. ["momentum", "value", "mean-reversion"].
   */
  strategies: z.array(z.string()).default([]),
  timeHorizon: timeHorizonSchema.default("swing"),
  /** Optional natural-language notes that further constrain the run. */
  notes: z.string().max(2000).optional(),
});
export type Scope = z.infer<typeof scopeSchema>;

/** A sensible default scope used by the cron entrypoint when none is provided. */
export const defaultScope: Scope = {
  symbols: ["AAPL", "BTC-USD"],
  assetClasses: ["equity", "crypto"],
  strategies: ["momentum"],
  timeHorizon: "swing",
};
