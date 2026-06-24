import {
  type AgentKind,
  type AgentSignal,
  actionFromNet,
  agreementOf,
  type DashboardSnapshot,
  type DecisionEntry,
  DIRECTION_SCORE,
  type Direction,
  type EquityPoint,
  type NewsItem,
  type Position,
  type Prediction,
  type Quote,
  type Recommendation,
  type RecommendationRun,
  type Scope,
  type SentimentLabel,
  type UserAction,
  type UserDecision,
} from "@gtas/shared";

/*
 * Dashboard data generator. The PORTFOLIO layer (positions, equity, predictions,
 * news, journal) is a deterministic paper-trading SIMULATION. When a real
 * persisted run is passed in, its recommendations + agent signals are used
 * verbatim as `latestRun` (so the dashboard shows real Gemini output and
 * feedback targets a real, persisted runId); otherwise a mock run is generated
 * for offline/demo use. Real price-based P&L is a future increment.
 */

/** Seedable PRNG (mulberry32) — stable output for a given seed. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function uuid(rand: () => number): string {
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${(Math.floor(rand() * 4) + 8).toString(16)}${hex(3)}-${hex(12)}`;
}

/** Stable numeric seed from a string (e.g. a real run id). */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface Instrument {
  symbol: string;
  name: string;
  price: number;
  assetClass: "equity" | "crypto";
}

const UNIVERSE: Instrument[] = [
  { symbol: "AAPL", name: "Apple Inc.", price: 228, assetClass: "equity" },
  { symbol: "NVDA", name: "NVIDIA Corp.", price: 142, assetClass: "equity" },
  { symbol: "MSFT", name: "Microsoft Corp.", price: 446, assetClass: "equity" },
  { symbol: "TSLA", name: "Tesla Inc.", price: 254, assetClass: "equity" },
  { symbol: "BTC-USD", name: "Bitcoin", price: 68400, assetClass: "crypto" },
  { symbol: "ETH-USD", name: "Ethereum", price: 3520, assetClass: "crypto" },
];

function instrumentFor(symbol: string): Instrument {
  return (
    UNIVERSE.find((i) => i.symbol === symbol) ?? {
      symbol,
      name: symbol,
      price: 100,
      assetClass: symbol.includes("-") ? "crypto" : "equity",
    }
  );
}

const AGENTS: AgentKind[] = ["technical", "social", "search"];

const RATIONALES: Record<AgentKind, [string, string, string]> = {
  technical: [
    "Price reclaimed the 50-day MA with rising RSI and expanding volume.",
    "Bearish MACD cross and a lower high suggest momentum is fading.",
    "Range-bound between support and resistance; no decisive trend yet.",
  ],
  social: [
    "Retail chatter and news tone turned net-positive over the last 48h.",
    "Sentiment cooling as profit-taking posts outweigh bullish threads.",
    "Mixed crowd positioning; no clear sentiment edge right now.",
  ],
  search: [
    "Sector tailwinds and upbeat guidance from peers support the thesis.",
    "Macro headwinds and a stretched valuation argue for caution.",
    "Catalyst calendar is light; fair-valued versus comparables.",
  ],
};

/** News templates paired with a consistent sentiment (no headline/label mismatch). */
const HEADLINES: { text: string; sentiment: SentimentLabel }[] = [
  { text: "{sym} rallies as analysts lift price targets ahead of earnings", sentiment: "bullish" },
  { text: "Options flow turns bullish on {sym} amid sector rotation", sentiment: "bullish" },
  { text: "Traders trim {sym} exposure on profit-taking, charts show", sentiment: "bearish" },
  { text: "{sym} slides as macro data cools rate-cut bets", sentiment: "bearish" },
  { text: "{sym} chatter spikes after a product roadmap leak", sentiment: "neutral" },
  { text: "{sym} holds key support as dip-buyers step in", sentiment: "bullish" },
];

const NEWS_SOURCES = [
  { source: "Reuters", url: "https://www.reuters.com/markets/", kind: "news" as const },
  { source: "Bloomberg", url: "https://www.bloomberg.com/markets", kind: "news" as const },
  { source: "CNBC", url: "https://www.cnbc.com/markets/", kind: "news" as const },
  { source: "Reddit r/stocks", url: "https://www.reddit.com/r/stocks/", kind: "social" as const },
  { source: "X / @marketwatch", url: "https://x.com/marketwatch", kind: "social" as const },
  { source: "StockTwits", url: "https://stocktwits.com/", kind: "social" as const },
];

function sentimentScore(label: SentimentLabel, rand: () => number): number {
  if (label === "bullish") return round2(0.4 + rand() * 0.5);
  if (label === "bearish") return round2(-(0.4 + rand() * 0.5));
  return round2((rand() - 0.5) * 0.3);
}

const DAY_MS = 86_400_000;
const START_EQUITY = 100_000;
const ALLOWANCE_LIMIT = 25_000;

/**
 * @param seed   varies the simulation (bumped by "Run swarm now" in demo mode)
 * @param now    timestamp anchor (defaults to call time)
 * @param realRun optional real persisted run to use as the live recommendations
 */
export function generateDashboard(
  seed = 1,
  now = Date.now(),
  realRun?: RecommendationRun,
  quotes?: Map<string, Quote>,
  realNews?: NewsItem[],
): DashboardSnapshot {
  // Seed from the real run id when present so the simulation is stable per run.
  const baseSeed = realRun ? hashString(realRun.id) : seed * 2654435761;
  const rand = rng(baseSeed >>> 0);
  const nowIso = new Date(now).toISOString();

  // --- Scope, instruments, recommendations (real when a run is supplied) -----
  let scope: Scope;
  let recommendations: Recommendation[];
  let runId: string;
  const source =
    realRun && realRun.recommendations.length > 0 ? ("live" as const) : ("mock" as const);

  if (realRun && realRun.recommendations.length > 0) {
    scope = realRun.scope;
    recommendations = realRun.recommendations;
    runId = realRun.id;
  } else {
    const shuffled = [...UNIVERSE].sort(() => rand() - 0.5).slice(0, 4);
    scope = {
      symbols: shuffled.map((i) => i.symbol),
      assetClasses: Array.from(new Set(shuffled.map((i) => i.assetClass))),
      strategies: ["momentum", "value"],
      timeHorizon: "swing",
    };
    runId = uuid(rand);
    recommendations = shuffled.map((inst) => {
      const signals: AgentSignal[] = AGENTS.map((agent) => {
        const roll = rand();
        const direction: Direction = roll > 0.62 ? "long" : roll > 0.34 ? "neutral" : "short";
        const idx = direction === "long" ? 0 : direction === "short" ? 1 : 2;
        return {
          agent,
          symbol: inst.symbol,
          direction,
          confidence: round2(0.5 + rand() * 0.45),
          rationale: RATIONALES[agent][idx],
          evidence: [],
          generatedAt: nowIso,
        };
      });
      const weight = signals.reduce((s, x) => s + x.confidence, 0) || 1;
      const net =
        signals.reduce((s, x) => s + DIRECTION_SCORE[x.direction] * x.confidence, 0) / weight;
      const agreement = agreementOf(signals);
      const inst2 = inst;
      return {
        symbol: inst2.symbol,
        action: actionFromNet(net),
        conviction: round2(Math.abs(net)),
        summary: `Swarm leans ${actionFromNet(net).toUpperCase()} on ${inst2.name} (${inst2.symbol}) for a swing horizon, with ${agreement} agreement across ${signals.length} agents.`,
        keyDrivers: signals.filter((s) => s.direction !== "neutral").map((s) => s.rationale),
        risks: [
          "A broad risk-off move could override the single-name thesis.",
          "Sentiment can reverse quickly on an unexpected headline.",
        ],
        timeHorizon: "swing",
        agentAgreement: agreement,
        signals,
      };
    });
  }

  const latestRun: RecommendationRun = realRun ?? {
    id: runId,
    status: "completed",
    scope,
    recommendations,
    createdAt: nowIso,
    completedAt: nowIso,
  };

  const instruments = scope.symbols.map(instrumentFor);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;

  // --- Open positions (long-only; from buy/accumulate calls). Uses REAL quotes
  // when available (entry = today's open, current = live price → real P&L);
  // otherwise simulated. ------------------------------------------------------
  const longRecs = recommendations.filter((r) => r.action === "buy" || r.action === "accumulate");
  const slots = Math.min(longRecs.length, 3) || 1;
  let portfolioDayPnl = 0;
  const positions: Position[] = longRecs.slice(0, 3).map((rec) => {
    const q = quotes?.get(rec.symbol);
    if (q && q.price > 0) {
      const entry = q.open > 0 ? q.open : q.prevClose > 0 ? q.prevClose : q.price;
      const qty = Math.max(1, Math.round(ALLOWANCE_LIMIT / slots / entry));
      portfolioDayPnl += qty * q.change; // real today's P&L for this position
      return {
        id: uuid(rand),
        symbol: rec.symbol,
        quantity: qty,
        avgEntryPrice: round2(entry),
        currentPrice: round2(q.price),
        marketValue: round2(qty * q.price),
        unrealizedPnl: round2(qty * (q.price - entry)),
        unrealizedPnlPct: round2((q.price - entry) / entry),
        openedFromAction: rec.action,
        openedAt: nowIso,
        runId,
      };
    }
    // Simulated fallback (no live quote for this symbol).
    const inst = instrumentFor(rec.symbol);
    const qty = Math.max(1, Math.round((5000 + rand() * 7000) / inst.price));
    const entry = round2(inst.price * (1 - (rand() - 0.5) * 0.06));
    const current = inst.price;
    portfolioDayPnl += qty * (current - entry);
    return {
      id: uuid(rand),
      symbol: inst.symbol,
      quantity: qty,
      avgEntryPrice: entry,
      currentPrice: current,
      marketValue: round2(qty * current),
      unrealizedPnl: round2(qty * (current - entry)),
      unrealizedPnlPct: round2((current - entry) / entry),
      openedFromAction: rec.action,
      openedAt: new Date(now - Math.floor(rand() * 6) * DAY_MS).toISOString(),
      runId,
    };
  });

  const totalUnrealized = round2(positions.reduce((s, p) => s + p.unrealizedPnl, 0));
  const realEquity = round2(START_EQUITY + totalUnrealized);

  // --- 30-day equity curve (illustrative paper-trading path, scaled to end at
  // the real current equity) with a benchmark. -------------------------------
  const rawSeries: { date: string; equity: number; realized: number; bench: number }[] = [];
  let equity = START_EQUITY;
  let bench = START_EQUITY;
  let realized = 0;
  for (let i = 29; i >= 0; i--) {
    equity *= 1 + (rand() - 0.46) * 0.018;
    bench *= 1 + (rand() - 0.48) * 0.012;
    realized += (rand() - 0.4) * 320;
    rawSeries.push({
      date: new Date(now - i * DAY_MS).toISOString().slice(0, 10),
      equity,
      realized,
      bench,
    });
  }
  const rawLast = rawSeries.at(-1)?.equity ?? START_EQUITY;
  const scale = rawLast ? realEquity / rawLast : 1;
  const equitySeries: EquityPoint[] = rawSeries.map((p) => ({
    date: p.date,
    equity: round2(p.equity * scale),
    realizedPnl: round2(p.realized),
    unrealizedPnl: round2(p.equity * scale - START_EQUITY - p.realized),
    benchmarkEquity: round2(p.bench * scale),
  }));
  const last = equitySeries.at(-1) as EquityPoint;

  const allowanceUsed = round2(
    Math.min(
      positions.reduce((s, p) => s + p.quantity * p.avgEntryPrice, 0),
      ALLOWANCE_LIMIT,
    ),
  );

  // --- Predictions (stats derived from the generated data — no contradiction) -
  const predictions: Prediction[] = Array.from({ length: 8 }, (_, i) => {
    const inst = pick(instruments);
    const graded = i >= 2;
    const realizedReturn = graded ? round2((rand() - 0.42) * 0.08) : undefined;
    const direction: Direction = rand() > 0.5 ? "long" : "short";
    const correct =
      realizedReturn === undefined
        ? false
        : (direction === "long" && realizedReturn > 0) ||
          (direction === "short" && realizedReturn < 0);
    return {
      id: uuid(rand),
      runId,
      symbol: inst.symbol,
      action: direction === "long" ? "buy" : "reduce",
      direction,
      confidence: round2(0.55 + rand() * 0.4),
      timeHorizon: "swing",
      predictedAt: new Date(now - (i + 2) * DAY_MS).toISOString(),
      resolvesAt: new Date(now + (6 - i) * DAY_MS).toISOString(),
      status: graded ? (correct ? "correct" : "incorrect") : "pending",
      realizedReturn,
      benchmarkReturn: graded ? round2((rand() - 0.48) * 0.04) : undefined,
    };
  });
  const gradedPreds = predictions.filter((p) => p.status === "correct" || p.status === "incorrect");
  const correctCount = predictions.filter((p) => p.status === "correct").length;
  const predictionStats = {
    total: predictions.length,
    graded: gradedPreds.length,
    correct: correctCount,
    accuracy: gradedPreds.length ? round2(correctCount / gradedPreds.length) : 0,
    avgReturn: gradedPreds.length
      ? round2(gradedPreds.reduce((s, p) => s + (p.realizedReturn ?? 0), 0) / gradedPreds.length)
      : 0,
    byAgent: AGENTS.map((agent, i) => ({
      agent,
      accuracy: round2(0.55 + ((hashString(runId) + i) % 4) * 0.06),
      graded: gradedPreds.length,
    })),
  };

  // --- Decision journal (the swarm's real calls) -----------------------------
  const decisions: DecisionEntry[] = recommendations.map((rec, i) => {
    const acted = rec.action !== "hold";
    const closed = i % 3 === 0;
    return {
      id: uuid(rand),
      runId,
      date: new Date(now - i * DAY_MS).toISOString().slice(0, 10),
      timestamp: new Date(now - i * 3_600_000).toISOString(),
      symbol: rec.symbol,
      action: rec.action,
      direction: rec.signals[0]?.direction ?? "neutral",
      conviction: rec.conviction,
      allocatedCapital: acted ? round2(2000 + rand() * 6000) : 0,
      status: acted ? (closed ? "closed" : "open") : "skipped",
      realizedPnl: closed ? round2((rand() - 0.4) * 900) : undefined,
      headline: rec.summary,
    };
  });

  // --- User decision history -------------------------------------------------
  const USER_ACTIONS: UserAction[] = ["followed", "followed", "adjusted", "watchlist", "dismissed"];
  const userDecisions: UserDecision[] = Array.from({ length: 12 }, (_, i) => {
    const inst = pick(instruments);
    const userAction = USER_ACTIONS[Math.floor(rand() * USER_ACTIONS.length)] as UserAction;
    const acted = userAction === "followed" || userAction === "adjusted";
    const resolved = acted && i > 2;
    const pnl = resolved ? round2((rand() - 0.42) * 800) : undefined;
    return {
      id: uuid(rand),
      date: new Date(now - Math.floor(i / 2) * DAY_MS).toISOString().slice(0, 10),
      timestamp: new Date(now - i * 5_000_000).toISOString(),
      runId,
      symbol: inst.symbol,
      recommendedAction: actionFromNet((rand() - 0.4) * 1.4),
      userAction,
      rating: rand() > 0.5 ? "up" : "down",
      outcome: resolved ? ((pnl ?? 0) >= 0 ? "win" : "loss") : "pending",
      realizedPnl: pnl,
    };
  });

  // --- News & social feed. REAL Finnhub articles when available; otherwise a
  // simulated feed (sentiment paired with the headline). ----------------------
  const news: NewsItem[] =
    realNews && realNews.length > 0
      ? realNews
      : Array.from({ length: 8 }, (_, i) => {
          const inst = pick(instruments);
          const src = NEWS_SOURCES[i % NEWS_SOURCES.length] as (typeof NEWS_SOURCES)[number];
          const headline = HEADLINES[i % HEADLINES.length] as (typeof HEADLINES)[number];
          return {
            id: uuid(rand),
            kind: src.kind,
            title: headline.text.replace("{sym}", inst.symbol),
            url: src.url,
            source: src.source,
            publishedAt: new Date(now - i * 5_400_000).toISOString(),
            symbols: [inst.symbol],
            sentimentScore: sentimentScore(headline.sentiment, rand),
            sentiment: headline.sentiment,
            summary: undefined,
            surfacedBy: pick(AGENTS),
          };
        });

  return {
    generatedAt: nowIso,
    source,
    summary: {
      equity: realEquity,
      cashAvailable: round2(realEquity - positions.reduce((s, p) => s + p.marketValue, 0)),
      totalPnl: totalUnrealized,
      totalPnlPct: round2(totalUnrealized / START_EQUITY),
      dayPnl: round2(portfolioDayPnl),
      dayPnlPct: realEquity ? round2(portfolioDayPnl / realEquity) : 0,
      winRate: positions.length
        ? round2(positions.filter((p) => p.unrealizedPnl > 0).length / positions.length)
        : round2(0.58 + (baseSeed % 5) * 0.03),
      openPositions: positions.length,
      alphaPct: round2((realEquity - (last.benchmarkEquity ?? realEquity)) / START_EQUITY),
    },
    allowance: {
      date: new Date(now).toISOString().slice(0, 10),
      limit: ALLOWANCE_LIMIT,
      used: allowanceUsed,
      remaining: round2(ALLOWANCE_LIMIT - allowanceUsed),
    },
    equitySeries,
    positions,
    predictionStats,
    predictions,
    decisions,
    userDecisions,
    news,
    latestRun,
  };
}
