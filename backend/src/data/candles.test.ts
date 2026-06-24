import { describe, expect, it } from "vitest";
import { getCandleSeries } from "./candles.js";

// No DB and no ALPHA_VANTAGE_API_KEY under test, so getCandleSeries fails soft
// to its deterministic synthetic series — exercising the offline fallback.

describe("getCandleSeries (offline → synthetic)", () => {
  it("returns a synthetic series of the requested length", async () => {
    const series = await getCandleSeries("FAKE", 30);
    expect(series.source).toBe("synthetic");
    expect(series.points).toHaveLength(30);
    expect(series.assetClass).toBe("equity");
  });

  it("is deterministic per symbol", async () => {
    const a = await getCandleSeries("FAKE", 30);
    const b = await getCandleSeries("FAKE", 30);
    expect(b.points).toEqual(a.points);
  });

  it("produces ascending dates and valid OHLC", async () => {
    const { points } = await getCandleSeries("FAKE", 20);
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const cur = points[i];
      expect(prev && cur && prev.date < cur.date).toBe(true);
    }
    for (const c of points) {
      expect(c.high).toBeGreaterThanOrEqual(c.low);
      expect(c.close).toBeGreaterThan(0);
    }
  });

  it("classifies a -USD symbol as crypto", async () => {
    const series = await getCandleSeries("ETH-USD", 10);
    expect(series.assetClass).toBe("crypto");
  });
});
