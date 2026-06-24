import { type CandleRange, type CandleSeries, candleRangeSchema, type Pool } from "@gtas/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../lib/api";
import { formatPct } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { usePool } from "../../lib/usePool";
import { PriceChart } from "../charts/PriceChart";
import { Panel } from "../ui/Panel";

const RANGES = candleRangeSchema.options as CandleRange[];
const RANGE_LABELS: Record<CandleRange, string> = {
  "1m": "1M",
  "3m": "3M",
  "6m": "6M",
  "1y": "1Y",
};

/** Symbols to chart: pinned first, then approved discoveries (deduped, capped). */
function poolSymbols(pool: Pool | undefined): string[] {
  if (!pool) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (symbol: string) => {
    if (seen.has(symbol)) return;
    seen.add(symbol);
    out.push(symbol);
  };
  for (const p of pool.pinned) add(p.symbol);
  for (const d of pool.discovered) if (d.approved) add(d.symbol);
  return out.slice(0, 12);
}

export function MarketData() {
  const [range, setRange] = useState<CandleRange>("3m");
  const poolQuery = usePool();
  const symbols = poolSymbols(poolQuery.data);

  const candlesQuery = useQuery({
    queryKey: ["candles", symbols, range],
    queryFn: () => api.getCandles(symbols, range),
    enabled: symbols.length > 0,
    // Daily candles barely change intraday, and the upstream free tier is tightly
    // rate-limited — cache so re-selecting a previously viewed range within a
    // session is served from cache rather than re-hitting the network.
    staleTime: 10 * 60_000,
  });

  const anySynthetic = candlesQuery.data?.series.some((s) => s.source === "synthetic");

  return (
    <Panel
      id="market"
      title="Market Data"
      icon="📊"
      subtitle="Daily price trends for the symbols in your watchlist"
      help={sectionHelp.market}
      action={
        <div className="flex gap-1 rounded-lg border border-edge/60 bg-canvas/40 p-0.5">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                r === range ? "bg-brand text-white" : "text-fg-muted hover:text-fg"
              }`}
            >
              {RANGE_LABELS[r]}
            </button>
          ))}
        </div>
      }
    >
      {poolQuery.isLoading ? (
        <p className="py-6 text-center text-sm text-fg-subtle">Loading your watchlist…</p>
      ) : poolQuery.isError ? (
        <p className="py-6 text-center text-sm text-loss">
          Couldn't load your watchlist — is the backend running?
        </p>
      ) : symbols.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-subtle">
          No symbols yet. Add pinned tickers or approve discovered ones in the{" "}
          <span className="font-semibold text-fg">Watchlist</span> to chart them here.
        </p>
      ) : candlesQuery.isLoading ? (
        <p className="py-6 text-center text-sm text-fg-subtle">Loading price history…</p>
      ) : candlesQuery.isError ? (
        <p className="py-6 text-center text-sm text-loss">
          Couldn't load price history. Try switching the range or refreshing.
        </p>
      ) : (
        <>
          {anySynthetic && (
            <p className="mb-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn">
              Showing simulated price history (no live market-data source configured). Set
              ALPHA_VANTAGE_API_KEY to pull real daily candles.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {(candlesQuery.data?.series ?? []).map((series) => (
              <SeriesCard key={series.symbol} series={series} />
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}

function SeriesCard({ series }: { series: CandleSeries }) {
  const closes = series.points.map((p) => p.close);
  const first = closes[0] ?? 0;
  const last = closes.at(-1) ?? 0;
  const changePct = first ? (last - first) / first : 0;
  const up = last >= first;

  return (
    <div className="rounded-xl border border-edge/60 bg-canvas/40 p-3">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="font-mono text-sm font-semibold text-fg">{series.symbol}</span>
        <span className="flex items-baseline gap-2">
          <span className="font-mono text-sm text-fg">{last.toFixed(2)}</span>
          <span className={`font-mono text-xs font-semibold ${up ? "text-gain" : "text-loss"}`}>
            {up ? "▲" : "▼"} {formatPct(Math.abs(changePct))}
          </span>
        </span>
      </div>
      <PriceChart values={closes} />
      <p className="mt-1 text-[10px] text-fg-subtle">
        {series.points.length} sessions · {series.source === "synthetic" ? "simulated" : "live"}
      </p>
    </div>
  );
}
