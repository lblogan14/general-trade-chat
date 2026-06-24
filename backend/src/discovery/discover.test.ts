import { describe, expect, it } from "vitest";
import { discoverSymbols } from "./discover.js";

// Runs in AGENT_MODE=stub, so discovery always uses the curated fallback —
// deterministic, offline, no API key.

describe("discoverSymbols (stub mode → curated)", () => {
  it("returns curated tickers for a field, capped by perField", async () => {
    const out = await discoverSymbols([{ sector: "semiconductors", assetClass: "equity" }], {
      perField: 3,
    });
    expect(out).toHaveLength(3);
    expect(out.every((d) => d.source === "curated")).toBe(true);
    expect(out.every((d) => d.sector === "semiconductors")).toBe(true);
    expect(out.every((d) => d.approved === false)).toBe(true);
    expect(out[0]?.symbol).toBe("NVDA");
  });

  it("excludes already-held symbols", async () => {
    const out = await discoverSymbols([{ sector: "semiconductors", assetClass: "equity" }], {
      perField: 5,
      exclude: ["NVDA"],
    });
    expect(out.map((d) => d.symbol)).not.toContain("NVDA");
    expect(out).toHaveLength(5);
  });

  it("dedupes a symbol shared across two fields", async () => {
    // GOOGL/META appear under communication_services; ensure no duplicate symbols.
    const out = await discoverSymbols(
      [
        { sector: "technology", assetClass: "equity" },
        { sector: "communication_services", assetClass: "equity" },
      ],
      { perField: 8 },
    );
    const symbols = out.map((d) => d.symbol);
    expect(new Set(symbols).size).toBe(symbols.length);
  });

  it("returns nothing when there are no fields", async () => {
    expect(await discoverSymbols([])).toEqual([]);
  });
});
