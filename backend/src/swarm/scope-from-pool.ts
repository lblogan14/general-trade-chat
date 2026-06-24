import { type AssetClass, defaultScope, type Pool, type Scope } from "@gtas/shared";

/**
 * Turn an approved preference pool into a run {@link Scope}. Pinned symbols take
 * priority, then approved discoveries fill the remaining slots up to the pool's
 * `maxSymbols` cap (which keeps a fields-heavy pool from ballooning a live run).
 *
 * An empty pool falls back to the shared `defaultScope`, so the cron/API always
 * have a sane universe even before the user curates one.
 */
export function buildScopeFromPool(pool: Pool): Scope {
  const seen = new Set<string>();
  const symbols: string[] = [];
  const assetClasses = new Set<AssetClass>();

  const add = (symbol: string, assetClass: AssetClass): void => {
    const s = symbol.toUpperCase();
    if (seen.has(s) || symbols.length >= pool.maxSymbols) return;
    seen.add(s);
    symbols.push(s);
    assetClasses.add(assetClass);
  };

  for (const p of pool.pinned) add(p.symbol, p.assetClass);
  for (const d of pool.discovered) {
    if (d.approved) add(d.symbol, d.assetClass);
  }

  if (symbols.length === 0) return defaultScope;

  return {
    symbols,
    assetClasses: assetClasses.size > 0 ? [...assetClasses] : defaultScope.assetClasses,
    strategies: defaultScope.strategies,
    timeHorizon: defaultScope.timeHorizon,
  };
}
