import { z } from "zod";
import { assetClassSchema } from "./scope.js";

/** A real, live market quote for one symbol. */
export const quoteSchema = z.object({
  symbol: z.string(),
  /** Current price. */
  price: z.number(),
  /** Today's opening price. */
  open: z.number(),
  /** Previous session close. */
  prevClose: z.number(),
  /** Absolute change today (price − prevClose). */
  change: z.number(),
  /** Fractional change today (e.g. -0.0157 = −1.57%). */
  changePct: z.number(),
  /** ISO timestamp the quote was observed. */
  asOf: z.string().datetime(),
});
export type Quote = z.infer<typeof quoteSchema>;

/** GET /api/quotes?symbols=A,B response. */
export const quotesResponseSchema = z.object({
  quotes: z.array(quoteSchema),
});
export type QuotesResponse = z.infer<typeof quotesResponseSchema>;

/** One daily OHLCV candle. `date` is a calendar day, `YYYY-MM-DD`. */
export const candleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
  volume: z.number().nonnegative(),
});
export type Candle = z.infer<typeof candleSchema>;

/** A daily time series for one symbol, oldest → newest. */
export const candleSeriesSchema = z.object({
  symbol: z.string(),
  assetClass: assetClassSchema.optional(),
  /** Origin of the data — real provider vs deterministic offline stand-in. */
  source: z.enum(["alpha_vantage", "synthetic"]),
  points: z.array(candleSchema),
});
export type CandleSeries = z.infer<typeof candleSeriesSchema>;

/** Selectable history windows for the market-data tab. */
export const candleRangeSchema = z.enum(["1m", "3m", "6m", "1y"]);
export type CandleRange = z.infer<typeof candleRangeSchema>;

/** Approximate trading days per range — used to trim a series for display. */
export const CANDLE_RANGE_DAYS: Record<CandleRange, number> = {
  "1m": 22,
  "3m": 66,
  "6m": 132,
  "1y": 252,
};

/** GET /api/candles?symbols=A,B&range=3m response. */
export const candlesResponseSchema = z.object({
  series: z.array(candleSeriesSchema),
});
export type CandlesResponse = z.infer<typeof candlesResponseSchema>;
