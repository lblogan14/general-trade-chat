import { z } from "zod";
import { agentKindSchema } from "./signal.js";

/** A discrete sentiment label for quick color-coding in the UI. */
export const sentimentLabelSchema = z.enum(["bullish", "neutral", "bearish"]);
export type SentimentLabel = z.infer<typeof sentimentLabelSchema>;

/** Whether an item came from news media or social platforms. */
export const sourceKindSchema = z.enum(["news", "social"]);
export type SourceKind = z.infer<typeof sourceKindSchema>;

/**
 * A collected news article or social post that fed an agent's analysis. These
 * back the "source verification" experience: every claim should trace to one of
 * these, with a clickable link and a timestamp (point-in-time discipline).
 */
export const newsItemSchema = z.object({
  id: z.string(),
  kind: sourceKindSchema,
  title: z.string(),
  url: z.string().url(),
  /** Publisher or platform, e.g. "Reuters", "Reddit r/stocks", "X/@handle". */
  source: z.string(),
  publishedAt: z.string().datetime(),
  /** Symbols this item is relevant to. */
  symbols: z.array(z.string()).default([]),
  /** Numeric sentiment in [-1, 1] plus a discrete label for fast color-coding. */
  sentimentScore: z.number().min(-1).max(1),
  sentiment: sentimentLabelSchema,
  /** Short, one-line takeaway. */
  summary: z.string().optional(),
  /** Which agent surfaced/used this item. */
  surfacedBy: agentKindSchema,
});
export type NewsItem = z.infer<typeof newsItemSchema>;

/** GET /api/news?symbols=A,B response. */
export const newsResponseSchema = z.object({
  news: z.array(newsItemSchema),
});
export type NewsResponse = z.infer<typeof newsResponseSchema>;
