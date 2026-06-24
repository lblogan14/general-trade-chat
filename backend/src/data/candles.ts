import type { AssetClass, Candle, CandleSeries } from "@gtas/shared";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { getStoredCandles, lastFetchedAt, upsertCandles } from "../persistence/candles-repo.js";

/**
 * Daily OHLCV candles for the market-data tab. Strategy (quota-conscious — Alpha
 * Vantage's free tier is ~25 requests/day):
 *
 *   1. If we refreshed this symbol within the TTL, serve the stored candles.
 *   2. Otherwise fetch from Alpha Vantage, persist, and serve.
 *   3. If there's no key / fetch fails, serve whatever is stored.
 *   4. If nothing is available (offline / stub), serve a deterministic synthetic
 *      series so the tab always renders.
 *
 * Freshness keys on *fetch time*, not the candle date — the latest daily bar
 * lags the calendar (last trading day), so dates would never look "fresh".
 */

const ALPHA = "https://www.alphavantage.co/query";
const REFRESH_TTL_MS = 18 * 60 * 60 * 1000; // ~once per day

function assetClassOf(symbol: string): AssetClass {
  return /-USD$/.test(symbol) ? "crypto" : "equity";
}

/** Keep the most recent `days` points (series is oldest → newest). */
function trim(points: Candle[], days: number): Candle[] {
  return days > 0 && points.length > days ? points.slice(-days) : points;
}

export async function getCandleSeries(symbol: string, rangeDays: number): Promise<CandleSeries> {
  const sym = symbol.trim().toUpperCase();
  const assetClass = assetClassOf(sym);

  // Every store access fails soft individually: a dead database must degrade to
  // "fetch live, skip caching" — never block the provider fetch into synthetic.
  const storeWarn = (err: unknown) => {
    logger.warn("candles.store_unavailable", { symbol: sym, error: String(err) });
    return null;
  };

  const fetched = await lastFetchedAt(sym).catch(storeWarn);
  const fresh = fetched != null && Date.now() - fetched.getTime() < REFRESH_TTL_MS;
  if (fresh) {
    const stored = (await getStoredCandles(sym).catch(storeWarn)) ?? [];
    if (stored.length > 0) {
      return {
        symbol: sym,
        assetClass,
        source: "alpha_vantage",
        points: trim(stored, rangeDays),
      };
    }
  }

  if (env.ALPHA_VANTAGE_API_KEY) {
    const points = await fetchDaily(sym, assetClass, rangeDays);
    if (points.length > 0) {
      // Persist best-effort; never fail the request over a write error.
      await upsertCandles(sym, points).catch((err) =>
        logger.warn("candles.persist_failed", { symbol: sym, error: String(err) }),
      );
      return {
        symbol: sym,
        assetClass,
        source: "alpha_vantage",
        points: trim(points, rangeDays),
      };
    }
  }

  // Stale but no fresh data fetched — serve whatever we have stored.
  const stored = (await getStoredCandles(sym).catch(storeWarn)) ?? [];
  if (stored.length > 0) {
    return { symbol: sym, assetClass, source: "alpha_vantage", points: trim(stored, rangeDays) };
  }

  return { symbol: sym, assetClass, source: "synthetic", points: synthSeries(sym, rangeDays) };
}

/** Fetch + parse a daily series from Alpha Vantage. Fails soft to `[]`. */
async function fetchDaily(
  symbol: string,
  assetClass: AssetClass,
  rangeDays: number,
): Promise<Candle[]> {
  try {
    const key = env.ALPHA_VANTAGE_API_KEY as string;
    const url =
      assetClass === "crypto"
        ? `${ALPHA}?function=DIGITAL_CURRENCY_DAILY&symbol=${encodeURIComponent(
            symbol.replace(/-USD$/, ""),
          )}&market=USD&apikey=${key}`
        : `${ALPHA}?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=${
            rangeDays > 100 ? "full" : "compact"
          }&apikey=${key}`;

    const res = await fetch(url);
    if (!res.ok) return [];
    const json = (await res.json()) as Record<string, unknown>;

    // Throttled / error payloads carry a Note/Information/Error Message field.
    if (json.Note || json.Information || json["Error Message"]) {
      logger.warn("candles.alpha_vantage_notice", {
        symbol,
        notice: String(json.Note ?? json.Information ?? json["Error Message"]),
      });
      return [];
    }

    const seriesKey =
      assetClass === "crypto" ? "Time Series (Digital Currency Daily)" : "Time Series (Daily)";
    const series = json[seriesKey] as Record<string, Record<string, string>> | undefined;
    if (!series) return [];

    const num = (o: Record<string, string>, ...keys: string[]): number => {
      for (const k of keys) {
        const v = o[k];
        if (v !== undefined) return Number(v);
      }
      return Number.NaN;
    };

    const points = Object.entries(series)
      .map(
        ([date, o]): Candle => ({
          date,
          open: num(o, "1. open", "1a. open (USD)"),
          high: num(o, "2. high", "2a. high (USD)"),
          low: num(o, "3. low", "3a. low (USD)"),
          close: num(o, "4. close", "4a. close (USD)"),
          volume: num(o, "5. volume", "5. volume (USD)", "6. volume") || 0,
        }),
      )
      .filter((c) => Number.isFinite(c.open) && Number.isFinite(c.close) && c.close > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    return points;
  } catch (err) {
    logger.warn("candles.fetch_failed", { symbol, error: String(err) });
    return [];
  }
}

// ---- Synthetic series (offline / stub fallback) ----------------------------
// OHLCV *values* are fully seeded by the symbol (stable across processes); the
// *dates* track the calendar (anchored on today) so the offline chart shows a
// recent window rather than stale dates. So the series is deterministic within
// a given UTC day but its dates shift day to day — fine for a display fallback,
// but don't key a cache or a cross-day snapshot test on it.

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small, fast seeded PRNG so a symbol always renders the same series. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The last `count` trading days (weekends skipped), oldest → newest. */
function recentTradingDays(count: number): string[] {
  const out: string[] = [];
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  while (out.length < count) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return out.reverse();
}

function synthSeries(symbol: string, rangeDays: number): Candle[] {
  const days = Math.max(2, rangeDays || 132);
  const rand = mulberry32(hashStr(symbol));
  const dates = recentTradingDays(days);
  const base = 20 + (hashStr(symbol) % 480); // $20–$500 starting level
  const drift = (rand() - 0.45) * 0.0008; // slight per-symbol bias

  const points: Candle[] = [];
  let close = base;
  for (const date of dates) {
    const open = close * (1 + (rand() - 0.5) * 0.01);
    const ret = drift + (rand() - 0.5) * 0.03;
    close = Math.max(1, open * (1 + ret));
    const high = Math.max(open, close) * (1 + rand() * 0.012);
    const low = Math.min(open, close) * (1 - rand() * 0.012);
    const volume = Math.round(1_000_000 + rand() * 9_000_000);
    points.push({
      date,
      open: round2(open),
      high: round2(high),
      low: round2(low),
      close: round2(close),
      volume,
    });
  }
  return points;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
