import {
  type DiscoveredSymbol,
  defaultScope,
  emptyPool,
  type PinnedSymbol,
  type Pool,
} from "@gtas/shared";
import { describe, expect, it } from "vitest";
import { buildScopeFromPool } from "./scope-from-pool.js";

const STAMP = "2026-01-01T00:00:00.000Z";

function pool(over: Partial<Pool>): Pool {
  return { ...emptyPool(STAMP), ...over };
}

function pin(symbol: string, assetClass: PinnedSymbol["assetClass"] = "equity"): PinnedSymbol {
  return { symbol, assetClass };
}

function disc(symbol: string, approved: boolean): DiscoveredSymbol {
  return {
    symbol,
    assetClass: "equity",
    sector: "technology",
    source: "curated",
    approved,
    discoveredAt: STAMP,
  };
}

describe("buildScopeFromPool", () => {
  it("falls back to the default scope when the pool is empty", () => {
    expect(buildScopeFromPool(pool({}))).toEqual(defaultScope);
  });

  it("includes pinned symbols then approved discoveries (skipping unapproved)", () => {
    const scope = buildScopeFromPool(
      pool({ pinned: [pin("AAPL")], discovered: [disc("NVDA", true), disc("AMD", false)] }),
    );
    expect(scope.symbols).toEqual(["AAPL", "NVDA"]);
  });

  it("caps the universe at maxSymbols, pinned first", () => {
    const scope = buildScopeFromPool(
      pool({
        maxSymbols: 2,
        pinned: [pin("AAPL"), pin("MSFT")],
        discovered: [disc("NVDA", true)],
      }),
    );
    expect(scope.symbols).toEqual(["AAPL", "MSFT"]);
  });

  it("dedupes a symbol that is both pinned and discovered", () => {
    const scope = buildScopeFromPool(
      pool({ pinned: [pin("AAPL")], discovered: [disc("AAPL", true)] }),
    );
    expect(scope.symbols).toEqual(["AAPL"]);
  });

  it("derives asset classes from the included symbols", () => {
    const scope = buildScopeFromPool(
      pool({ pinned: [pin("AAPL", "equity"), pin("BTC-USD", "crypto")] }),
    );
    expect(scope.assetClasses.sort()).toEqual(["crypto", "equity"]);
  });
});
