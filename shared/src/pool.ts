import { z } from "zod";
import { assetClassSchema } from "./scope.js";

/**
 * The user preference pool: a curated universe the swarm focuses on, instead of
 * defaulting to whatever well-known megacaps come to mind. It has two halves:
 *
 *  - `pinned`  — explicit symbols the user always wants analyzed.
 *  - `fields`  — sectors/industries; a discovery step expands each into candidate
 *                tickers (`discovered`) the user approves before they count.
 *
 * `buildScopeFromPool` (backend) turns an approved pool into a run `Scope`.
 */

/** Fixed sector taxonomy (GICS-style). The discovery step screens within one. */
export const sectorSchema = z.enum([
  "technology",
  "semiconductors",
  "communication_services",
  "healthcare",
  "financials",
  "consumer_discretionary",
  "consumer_staples",
  "industrials",
  "energy",
  "utilities",
  "materials",
  "real_estate",
]);
export type Sector = z.infer<typeof sectorSchema>;

/** Human-readable sector labels for UI dropdowns/legends. */
export const SECTOR_LABELS: Record<Sector, string> = {
  technology: "Technology",
  semiconductors: "Semiconductors",
  communication_services: "Communication Services",
  healthcare: "Healthcare",
  financials: "Financials",
  consumer_discretionary: "Consumer Discretionary",
  consumer_staples: "Consumer Staples",
  industrials: "Industrials",
  energy: "Energy",
  utilities: "Utilities",
  materials: "Materials",
  real_estate: "Real Estate",
};

/** Normalize a ticker to the canonical upper-cased, trimmed form. */
const symbolField = z
  .string()
  .min(1)
  .max(15)
  .transform((s) => s.trim().toUpperCase());

/** An explicit symbol the user always wants in scope. */
export const pinnedSymbolSchema = z.object({
  symbol: symbolField,
  assetClass: assetClassSchema.default("equity"),
  note: z.string().max(280).optional(),
});
export type PinnedSymbol = z.infer<typeof pinnedSymbolSchema>;

/** A sector preference; expanded into candidate tickers by the discovery step. */
export const preferredFieldSchema = z.object({
  sector: sectorSchema,
  assetClass: assetClassSchema.default("equity"),
});
export type PreferredField = z.infer<typeof preferredFieldSchema>;

/** Where a discovered ticker came from (live LLM screen vs offline seed map). */
export const discoverySourceSchema = z.enum(["llm", "curated"]);
export type DiscoverySource = z.infer<typeof discoverySourceSchema>;

/** A ticker proposed by the discovery step for one of the user's fields. */
export const discoveredSymbolSchema = z.object({
  symbol: symbolField,
  assetClass: assetClassSchema.default("equity"),
  sector: sectorSchema,
  source: discoverySourceSchema,
  /** One line on why this ticker fits the sector (for the approve/prune UI). */
  rationale: z.string().max(500).optional(),
  /** Only approved discoveries are eligible to enter a run's scope. */
  approved: z.boolean().default(false),
  discoveredAt: z.string().datetime(),
});
export type DiscoveredSymbol = z.infer<typeof discoveredSymbolSchema>;

/** Hard ceiling on the per-run universe — well under scope's own 50 limit. */
export const POOL_MAX_SYMBOLS_LIMIT = 30;
/** Default cap when a pool is first created. */
export const DEFAULT_MAX_SYMBOLS = 15;

const maxSymbolsField = z.number().int().min(1).max(POOL_MAX_SYMBOLS_LIMIT);

/**
 * Sentinel `updatedAt` for a pool that has never been saved. A real edit always
 * carries a current stamp, so clients can tell "no data yet" apart from "newer
 * state" (a fabricated fresh stamp must never outrank the user's local edits).
 */
export const POOL_EPOCH = "1970-01-01T00:00:00.000Z";

/** The full persisted pool (a single global record for this single-user app). */
export const poolSchema = z.object({
  pinned: z.array(pinnedSymbolSchema).max(50).default([]),
  fields: z.array(preferredFieldSchema).max(20).default([]),
  discovered: z.array(discoveredSymbolSchema).max(200).default([]),
  /** Upper bound on symbols sent to a single swarm run (pinned first). */
  maxSymbols: maxSymbolsField.default(DEFAULT_MAX_SYMBOLS),
  updatedAt: z.string().datetime(),
});
export type Pool = z.infer<typeof poolSchema>;

/**
 * Response shape for every `/api/pool*` route: the pool plus whether it is
 * durably stored. `persisted: false` means the database was unreachable and the
 * value lives only in server memory — the UI must warn instead of saying "Saved".
 */
export const poolResponseSchema = poolSchema.extend({
  persisted: z.boolean(),
});
export type PoolResponse = z.infer<typeof poolResponseSchema>;

/** PUT /api/pool body — replaces the curated halves; never touches `discovered`. */
export const poolUpdateInputSchema = z.object({
  pinned: z.array(pinnedSymbolSchema).max(50).optional(),
  fields: z.array(preferredFieldSchema).max(20).optional(),
  maxSymbols: maxSymbolsField.optional(),
});
export type PoolUpdateInput = z.infer<typeof poolUpdateInputSchema>;

/**
 * PATCH /api/pool/discovered body — approve and/or prune discovered tickers by
 * symbol. `approve` flips `approved` true; `reject` drops them from the pool.
 */
export const discoveredPatchSchema = z.object({
  approve: z.array(symbolField).default([]),
  reject: z.array(symbolField).default([]),
});
export type DiscoveredPatch = z.infer<typeof discoveredPatchSchema>;

/** A fresh, empty pool stamped at `now` (ISO). */
export function emptyPool(now: string): Pool {
  return {
    pinned: [],
    fields: [],
    discovered: [],
    maxSymbols: DEFAULT_MAX_SYMBOLS,
    updatedAt: now,
  };
}
