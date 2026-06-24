import { type NewsItem, newsItemSchema, type Quote, type SentimentLabel } from "@gtas/shared";
import { env } from "../env.js";
import { mapLimit } from "../lib/concurrency.js";
import { logger } from "../logger.js";

/**
 * Real market data via Finnhub (free tier). Quotes are live; company-news is
 * real with article URLs. Results are cached briefly to respect rate limits
 * (~60 req/min). Every call fails soft (returns null/[]) so the dashboard always
 * degrades gracefully to the simulated layer if the API is unavailable.
 */

const FINNHUB = "https://finnhub.io/api/v1";
const QUOTE_TTL = 30_000; // 30s
const NEWS_TTL = 5 * 60_000; // 5m
/** Max in-flight upstream calls per fan-out (Finnhub ~60/min). */
const FETCH_CONCURRENCY = 4;
/** Hard ceiling on distinct cached symbols, so the caches can't grow unbounded. */
const CACHE_MAX_ENTRIES = 500;

interface Cached<T> {
  data: T;
  ts: number;
}

/**
 * TTL read + bounded write. Returns the cached value only if still fresh, and
 * deletes it when stale. On write, evicts the oldest entries once over the size
 * cap (Map preserves insertion order) so the cache can't leak in a long-lived
 * live deployment that sees many distinct symbols over time.
 */
function cacheGet<T>(cache: Map<string, Cached<T>>, key: string, ttl: number): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (now() - hit.ts >= ttl) {
    cache.delete(key);
    return undefined;
  }
  return hit.data;
}

function cacheSet<T>(cache: Map<string, Cached<T>>, key: string, data: T): void {
  cache.delete(key); // re-insert at the end so eviction is LRU-by-write
  cache.set(key, { data, ts: now() });
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

const quoteCache = new Map<string, Cached<Quote>>();
const newsCache = new Map<string, Cached<NewsItem[]>>();

/** Map our symbols to Finnhub's (crypto `BTC-USD` → `BINANCE:BTCUSDT`). */
function toFinnhubSymbol(symbol: string): string {
  const m = symbol.match(/^([A-Z]+)-USD$/);
  return m ? `BINANCE:${m[1]}USDT` : symbol;
}

function now(): number {
  return Date.now();
}

export async function getQuote(symbol: string): Promise<Quote | null> {
  const cached = cacheGet(quoteCache, symbol, QUOTE_TTL);
  if (cached) return cached;
  if (!env.FINNHUB_API_KEY) return null;

  try {
    const url = `${FINNHUB}/quote?symbol=${encodeURIComponent(toFinnhubSymbol(symbol))}&token=${env.FINNHUB_API_KEY}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as {
      c?: number;
      o?: number;
      pc?: number;
      d?: number;
      dp?: number;
      t?: number;
    };
    if (typeof j.c !== "number" || j.c === 0) return null;
    const quote: Quote = {
      symbol,
      price: j.c,
      open: j.o ?? j.c,
      prevClose: j.pc ?? j.c,
      change: j.d ?? 0,
      changePct: typeof j.dp === "number" ? j.dp / 100 : 0,
      asOf: new Date(j.t ? j.t * 1000 : now()).toISOString(),
    };
    cacheSet(quoteCache, symbol, quote);
    return quote;
  } catch (err) {
    logger.warn("market.quote_failed", { symbol, error: String(err) });
    return null;
  }
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const results = await mapLimit(symbols, FETCH_CONCURRENCY, (s) => getQuote(s));
  return results.filter((q): q is Quote => q !== null);
}

const BULLISH =
  /\b(beat|beats|surge|surges|rally|rallies|soar|jump|jumps|upgrade|raises?|record|gain|gains|bull|outperform|tops?|growth)\b/i;
const BEARISH =
  /\b(miss|misses|fall|falls|drop|drops|slump|plunge|cut|cuts|downgrade|lawsuit|probe|warn|warns|bear|underperform|loss|losses|sink|tumble)\b/i;

function sentimentOf(headline: string): { label: SentimentLabel; score: number } {
  const bull = BULLISH.test(headline);
  const bear = BEARISH.test(headline);
  if (bull && !bear) return { label: "bullish", score: 0.5 };
  if (bear && !bull) return { label: "bearish", score: -0.5 };
  return { label: "neutral", score: 0 };
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function getCompanyNews(symbol: string, limit = 3): Promise<NewsItem[]> {
  const cached = cacheGet(newsCache, symbol, NEWS_TTL);
  if (cached) return cached;
  if (!env.FINNHUB_API_KEY) return [];

  try {
    const to = new Date();
    const from = new Date(to.getTime() - 14 * 86_400_000);
    const url = `${FINNHUB}/company-news?symbol=${encodeURIComponent(symbol)}&from=${ymd(from)}&to=${ymd(to)}&token=${env.FINNHUB_API_KEY}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const raw = (await res.json()) as Array<{
      id?: number;
      headline?: string;
      url?: string;
      source?: string;
      datetime?: number;
      summary?: string;
    }>;
    const items: NewsItem[] = raw
      .filter((a) => a.headline && a.url)
      .slice(0, limit)
      .map((a) => {
        const s = sentimentOf(a.headline as string);
        return {
          id: `${symbol}-${a.id ?? a.url}`,
          kind: "news" as const,
          title: a.headline as string,
          url: a.url as string,
          source: a.source ?? "Finnhub",
          publishedAt: new Date((a.datetime ?? now() / 1000) * 1000).toISOString(),
          symbols: [symbol],
          sentimentScore: s.score,
          sentiment: s.label,
          summary: a.summary || undefined,
          surfacedBy: "search" as const,
        };
      })
      // Validate each item against the contract and drop the malformed ones
      // (e.g. a non-URL `url` from the provider) so invalid data can't reach the
      // client — the route-level `checked()` is dev-only and advisory.
      .filter((item) => {
        const r = newsItemSchema.safeParse(item);
        if (r.success) return true;
        logger.warn("market.news_item_dropped", { symbol, error: r.error.message });
        return false;
      });
    cacheSet(newsCache, symbol, items);
    return items;
  } catch (err) {
    logger.warn("market.news_failed", { symbol, error: String(err) });
    return [];
  }
}

export async function getNewsForSymbols(symbols: string[], perSymbol = 3): Promise<NewsItem[]> {
  const all = await Promise.all(symbols.map((s) => getCompanyNews(s, perSymbol)));
  return all
    .flat()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 12);
}
