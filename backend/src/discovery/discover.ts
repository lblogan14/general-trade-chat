import type { DiscoveredSymbol, PreferredField, Sector } from "@gtas/shared";
import { discoveredSymbolSchema, SECTOR_LABELS } from "@gtas/shared";
import { z } from "zod";
import { isStubMode } from "../env.js";
import { getChatModel } from "../llm/provider.js";
import { logger } from "../logger.js";
import { CURATED_SECTOR_TICKERS } from "./curated.js";

/**
 * Expand the user's preferred *fields* (sectors) into candidate tickers — the
 * pre-swarm "universe construction" step. This is intentionally NOT a swarm
 * `Agent` (those analyze one symbol each); it runs once, before the graph, to
 * decide *which* symbols are worth the swarm's attention.
 *
 * Live mode asks the fast LLM to screen each sector for liquid names; stub mode
 * (and any live failure) falls back to the deterministic curated seed map. The
 * result is always a set of UNAPPROVED `DiscoveredSymbol`s for the user to vet.
 */

export interface DiscoverOptions {
  /** Max tickers to propose per field. */
  perField?: number;
  /** Symbols already in the pool (pinned/discovered) to avoid re-proposing. */
  exclude?: Iterable<string>;
}

const DEFAULT_PER_FIELD = 5;

/** Structured output contract for the live screening call. */
const llmScreenSchema = z.object({
  picks: z
    .array(
      z.object({
        sector: z.string(),
        symbols: z
          .array(
            z.object({
              symbol: z.string(),
              rationale: z.string().optional(),
            }),
          )
          .max(12),
      }),
    )
    .default([]),
});

function curatedFor(
  fields: PreferredField[],
  perField: number,
  exclude: Set<string>,
): DiscoveredSymbol[] {
  const discoveredAt = new Date().toISOString();
  const out: DiscoveredSymbol[] = [];
  for (const field of fields) {
    let added = 0;
    for (const symbol of CURATED_SECTOR_TICKERS[field.sector]) {
      if (added >= perField) break;
      if (exclude.has(symbol)) continue;
      exclude.add(symbol);
      out.push({
        symbol,
        assetClass: field.assetClass,
        sector: field.sector,
        source: "curated",
        approved: false,
        discoveredAt,
      });
      added++;
    }
  }
  return out;
}

async function llmScreen(
  fields: PreferredField[],
  perField: number,
  exclude: Set<string>,
): Promise<DiscoveredSymbol[]> {
  const model = await getChatModel({ tier: "fast" });
  const structured = model.withStructuredOutput(llmScreenSchema, { name: "sector_screen" });

  const sectorList = fields.map((f) => `- ${f.sector} (${SECTOR_LABELS[f.sector]})`).join("\n");
  const excludeList = [...exclude].join(", ") || "(none)";

  const result = await structured.invoke([
    {
      role: "system",
      content:
        "You are a market-screening analyst. For each requested sector, propose the most" +
        " liquid, currently-tradable US-listed tickers that genuinely belong to that sector." +
        " Return ONLY real, valid ticker symbols. Give a short (<=12 word) rationale each." +
        " Do not include any symbol from the exclude list.",
    },
    {
      role: "user",
      content:
        `Sectors:\n${sectorList}\n\n` +
        `Propose up to ${perField} tickers per sector.\n` +
        `Exclude these (already chosen): ${excludeList}.\n` +
        "Use the exact sector keys given above in your response.",
    },
  ]);

  // Map sector key → field so we can attach the right asset class.
  const fieldBySector = new Map<Sector, PreferredField>(fields.map((f) => [f.sector, f]));
  const discoveredAt = new Date().toISOString();
  const out: DiscoveredSymbol[] = [];

  for (const group of result.picks) {
    const sector = group.sector as Sector;
    const field = fieldBySector.get(sector);
    if (!field) continue; // model echoed an unrequested sector — skip
    let added = 0;
    for (const pick of group.symbols) {
      if (added >= perField) break;
      const symbol = pick.symbol.trim().toUpperCase();
      if (!symbol || exclude.has(symbol)) continue;
      // Validate against the persisted contract before the entry can reach the
      // pool — a malformed LLM "symbol" must be dropped here, not stored.
      const candidate = discoveredSymbolSchema.safeParse({
        symbol,
        assetClass: field.assetClass,
        sector,
        source: "llm",
        rationale: pick.rationale?.slice(0, 500),
        approved: false,
        discoveredAt,
      });
      if (!candidate.success) {
        logger.warn("discovery.invalid_pick_dropped", { symbol, error: candidate.error.message });
        continue;
      }
      exclude.add(symbol);
      out.push(candidate.data);
      added++;
    }
  }
  return out;
}

export async function discoverSymbols(
  fields: PreferredField[],
  opts: DiscoverOptions = {},
): Promise<DiscoveredSymbol[]> {
  if (fields.length === 0) return [];
  const perField = opts.perField ?? DEFAULT_PER_FIELD;
  const exclude = new Set<string>([...(opts.exclude ?? [])].map((s) => s.toUpperCase()));

  if (isStubMode) return curatedFor(fields, perField, exclude);

  try {
    const live = await llmScreen(fields, perField, new Set(exclude));
    // If the model returned nothing usable, fall back so the user still gets picks.
    if (live.length === 0) return curatedFor(fields, perField, exclude);
    return live;
  } catch (err) {
    logger.warn("discovery.llm_failed_fallback_curated", { error: String(err) });
    return curatedFor(fields, perField, exclude);
  }
}
