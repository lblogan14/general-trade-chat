import type {
  Action,
  AgentKind,
  AgentSignal,
  DashboardSnapshot,
  DecisionEntry,
  Direction,
  EquityPoint,
  NewsItem,
  Position,
  Prediction,
  Recommendation,
  RecommendationRun,
  SentimentLabel,
  UserAction,
  UserDecision,
} from "@gtas/shared";

/*
 * Deterministic mock data for the control center. Generated once per "run" and
 * cached by TanStack Query. Conforms to the @gtas/shared contract so the real
 * backend (paper-trading engine) can drop in behind the same shapes later.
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

const AGENTS: AgentKind[] = ["technical", "social", "search"];

const RATIONALES: Record<AgentKind, string[]> = {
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

const DIRECTION_SCORE: Record<Direction, number> = { long: 1, short: -1, neutral: 0 };

function actionFromNet(net: number): Action {
  if (net >= 0.5) return "buy";
  if (net >= 0.15) return "accumulate";
  if (net > -0.15) return "hold";
  if (net > -0.5) return "reduce";
  return "sell";
}

function agreementOf(signals: AgentSignal[]): Recommendation["agentAgreement"] {
  const longs = signals.filter((s) => s.direction === "long").length;
  const shorts = signals.filter((s) => s.direction === "short").length;
  const neutrals = signals.length - longs - shorts;
  const top = Math.max(longs, shorts, neutrals);
  if (top === signals.length) return "unanimous";
  if (longs > 0 && shorts > 0 && longs === shorts) return "contested";
  if (top >= Math.ceil((signals.length * 2) / 3)) return "majority";
  return "split";
}

const NEWS_SOURCES = [
  { source: "Reuters", url: "https://www.reuters.com/markets/", kind: "news" as const },
  { source: "Bloomberg", url: "https://www.bloomberg.com/markets", kind: "news" as const },
  { source: "CNBC", url: "https://www.cnbc.com/markets/", kind: "news" as const },
  { source: "Reddit r/stocks", url: "https://www.reddit.com/r/stocks/", kind: "social" as const },
  { source: "X / @marketwatch", url: "https://x.com/marketwatch", kind: "social" as const },
  { source: "StockTwits", url: "https://stocktwits.com/", kind: "social" as const },
];

const HEADLINES = [
  "{sym} rallies as analysts lift price targets ahead of earnings",
  "Options flow turns bullish on {sym} amid sector rotation",
  "Traders trim {sym} exposure on profit-taking, charts show",
  "{sym} chatter spikes after product roadmap leak",
  "Macro data cools rate-cut bets, pressuring {sym}",
  "{sym} holds key support as dip-buyers step in",
];

function sentimentFromScore(score: number): SentimentLabel {
  if (score > 0.2) return "bullish";
  if (score < -0.2) return "bearish";
  return "neutral";
}

const DAY_MS = 86_400_000;

export function generateDashboard(seed = 1, now = Date.now()): DashboardSnapshot {
  const rand = rng(seed * 2654435761);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;

  // Scope: 4 instruments.
  const instruments = [...UNIVERSE].sort(() => rand() - 0.5).slice(0, 4);
  const scope = {
    symbols: instruments.map((i) => i.symbol),
    assetClasses: Array.from(new Set(instruments.map((i) => i.assetClass))),
    strategies: ["momentum", "value"],
    timeHorizon: "swing" as const,
  };

  const runId = uuid(rand);
  const nowIso = new Date(now).toISOString();

  // Per-symbol signals + synthesized recommendation.
  const recommendations: Recommendation[] = instruments.map((inst) => {
    const signals: AgentSignal[] = AGENTS.map((agent) => {
      const roll = rand();
      const direction: Direction = roll > 0.62 ? "long" : roll > 0.34 ? "neutral" : "short";
      const confidence = round2(0.5 + rand() * 0.45);
      const idx = direction === "long" ? 0 : direction === "short" ? 1 : 2;
      return {
        agent,
        symbol: inst.symbol,
        direction,
        confidence,
        rationale: RATIONALES[agent][idx] as string,
        evidence: [],
        generatedAt: nowIso,
      };
    });

    const weight = signals.reduce((s, x) => s + x.confidence, 0) || 1;
    const net =
      signals.reduce((s, x) => s + DIRECTION_SCORE[x.direction] * x.confidence, 0) / weight;
    const action = actionFromNet(net);
    const conviction = round2(Math.abs(net));

    return {
      symbol: inst.symbol,
      action,
      conviction,
      summary: `Swarm leans ${action.toUpperCase()} on ${inst.name} (${inst.symbol}) for a swing horizon, with ${agreementOf(signals)} agreement across ${signals.length} agents.`,
      keyDrivers: signals.filter((s) => s.direction !== "neutral").map((s) => s.rationale),
      risks: [
        "A broad risk-off move could override the single-name thesis.",
        "Sentiment can reverse quickly on an unexpected headline.",
      ],
      timeHorizon: "swing",
      agentAgreement: agreementOf(signals),
      signals,
    };
  });

  const latestRun: RecommendationRun = {
    id: runId,
    status: "completed",
    scope,
    recommendations,
    createdAt: nowIso,
    completedAt: nowIso,
  };

  // 30-day equity curve with a benchmark.
  const startEquity = 100_000;
  const equitySeries: EquityPoint[] = [];
  let equity = startEquity;
  let bench = startEquity;
  let realized = 0;
  for (let i = 29; i >= 0; i--) {
    const drift = (rand() - 0.46) * 0.018;
    equity *= 1 + drift;
    bench *= 1 + (rand() - 0.48) * 0.012;
    realized += (rand() - 0.4) * 320;
    equitySeries.push({
      date: new Date(now - i * DAY_MS).toISOString().slice(0, 10),
      equity: round2(equity),
      realizedPnl: round2(realized),
      unrealizedPnl: round2(equity - startEquity - realized),
      benchmarkEquity: round2(bench),
    });
  }
  const last = equitySeries.at(-1) as EquityPoint;
  const prev = equitySeries.at(-2) as EquityPoint;

  // Open simulated positions.
  const positions: Position[] = instruments.slice(0, 3).map((inst, i) => {
    const dir =
      recommendations[i]?.action === "sell" || recommendations[i]?.action === "short" ? -1 : 1;
    const qty = dir * Math.max(1, Math.round((6000 + rand() * 6000) / inst.price));
    const entry = round2(inst.price * (1 - (rand() - 0.5) * 0.06));
    const current = inst.price;
    const marketValue = round2(qty * current);
    const unrealized = round2(qty * (current - entry));
    return {
      id: uuid(rand),
      symbol: inst.symbol,
      quantity: qty,
      avgEntryPrice: entry,
      currentPrice: current,
      marketValue,
      unrealizedPnl: unrealized,
      unrealizedPnlPct: round2((current - entry) / entry),
      openedFromAction: (recommendations[i]?.action ?? "buy") as Action,
      openedAt: new Date(now - Math.floor(rand() * 6) * DAY_MS).toISOString(),
      runId,
    };
  });

  const allowanceLimit = 25_000;
  const allowanceUsed = round2(
    positions.reduce((s, p) => s + Math.abs(p.quantity) * p.avgEntryPrice, 0) % allowanceLimit,
  );

  // Predictions (mix graded + pending).
  const predictions: Prediction[] = Array.from({ length: 6 }, (_, i) => {
    const inst = pick(UNIVERSE);
    const graded = i > 1;
    const realizedReturn = graded ? round2((rand() - 0.42) * 0.08) : undefined;
    const confidence = round2(0.55 + rand() * 0.4);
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
      confidence,
      timeHorizon: "swing",
      predictedAt: new Date(now - (i + 2) * DAY_MS).toISOString(),
      resolvesAt: new Date(now + (5 - i) * DAY_MS).toISOString(),
      status: graded ? (correct ? "correct" : "incorrect") : "pending",
      realizedReturn,
      benchmarkReturn: graded ? round2((rand() - 0.48) * 0.04) : undefined,
    };
  });

  const gradedPreds = predictions.filter((p) => p.status === "correct" || p.status === "incorrect");
  const predictionStats = {
    total: 42,
    graded: 34,
    correct: 22,
    accuracy: round2(22 / 34),
    avgReturn: round2(
      gradedPreds.reduce((s, p) => s + (p.realizedReturn ?? 0), 0) / (gradedPreds.length || 1) ||
        0.012,
    ),
    byAgent: AGENTS.map((agent, i) => ({
      agent,
      accuracy: round2(0.55 + ((seed + i) % 4) * 0.06),
      graded: 30 + i,
    })),
  };

  // Decision journal.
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

  // The user's own decision history (historical user data).
  const USER_ACTIONS: UserAction[] = ["followed", "followed", "adjusted", "watchlist", "dismissed"];
  const userDecisions: UserDecision[] = Array.from({ length: 12 }, (_, i) => {
    const inst = pick(UNIVERSE);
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

  // News + social feed.
  const news: NewsItem[] = Array.from({ length: 8 }, (_, i) => {
    const inst = pick(instruments);
    const src = NEWS_SOURCES[i % NEWS_SOURCES.length] as (typeof NEWS_SOURCES)[number];
    const score = round2((rand() - 0.45) * 1.6);
    return {
      id: uuid(rand),
      kind: src.kind,
      title: (HEADLINES[i % HEADLINES.length] as string).replace("{sym}", inst.symbol),
      url: src.url,
      source: src.source,
      publishedAt: new Date(now - i * 5_400_000).toISOString(),
      symbols: [inst.symbol],
      sentimentScore: score,
      sentiment: sentimentFromScore(score),
      summary: undefined,
      surfacedBy: score === 0 ? "search" : pick(AGENTS),
    };
  });

  return {
    generatedAt: nowIso,
    summary: {
      equity: last.equity,
      cashAvailable: round2(last.equity - positions.reduce((s, p) => s + p.marketValue, 0)),
      totalPnl: round2(last.equity - startEquity),
      totalPnlPct: round2((last.equity - startEquity) / startEquity),
      dayPnl: round2(last.equity - prev.equity),
      dayPnlPct: round2((last.equity - prev.equity) / prev.equity),
      winRate: round2(0.58 + (seed % 5) * 0.03),
      openPositions: positions.length,
      alphaPct: round2((last.equity - (last.benchmarkEquity ?? last.equity)) / startEquity),
    },
    allowance: {
      date: new Date(now).toISOString().slice(0, 10),
      limit: allowanceLimit,
      used: allowanceUsed,
      remaining: round2(allowanceLimit - allowanceUsed),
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
