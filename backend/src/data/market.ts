import type { NewsItem, Quote, SentimentLabel } from "@gtas/shared";
import { env } from "../env.js";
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

interface Cached<T> {
  data: T;
  ts: number;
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
  const cached = quoteCache.get(symbol);
  if (cached && now() - cached.ts < QUOTE_TTL) return cached.data;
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
    quoteCache.set(symbol, { data: quote, ts: now() });
    return quote;
  } catch (err) {
    logger.warn("market.quote_failed", { symbol, error: String(err) });
    return null;
  }
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const results = await Promise.all(symbols.map((s) => getQuote(s)));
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

export async function getCompanyNews(symbol: string, limit = 3): Promise<NewsItem[]> {
  const cached = newsCache.get(symbol);
  if (cached && now() - cached.ts < NEWS_TTL) return cached.data;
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
      });
    newsCache.set(symbol, { data: items, ts: now() });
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
