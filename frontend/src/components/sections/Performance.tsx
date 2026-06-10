import type { EquityPoint, PortfolioSummary, Position } from "@gtas/shared";
import { useState } from "react";
import { formatCurrency, formatSignedPct } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { SEMANTIC } from "../../lib/palette";
import { AreaChart } from "../charts/AreaChart";
import { DeltaBadge, Pill } from "../ui/Badges";
import { Panel } from "../ui/Panel";
import { Term } from "../ui/Term";

interface Props {
  summary: PortfolioSummary;
  equitySeries: EquityPoint[];
  positions: Position[];
}

const RANGES = [
  { label: "1W", days: 7 },
  { label: "1M", days: 30 },
  { label: "All", days: 9999 },
] as const;

export function Performance({ summary, equitySeries, positions }: Props) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(RANGES[1]);
  const sliced = equitySeries.slice(-range.days);
  const points = sliced.map((p) => ({
    label: p.date,
    value: p.equity,
    benchmark: p.benchmarkEquity,
  }));

  return (
    <Panel
      id="performance"
      title="Performance"
      icon="📈"
      subtitle="Paper-trading equity vs benchmark"
      help={sectionHelp.performance}
      className="lg:col-span-2"
      action={
        <div className="flex gap-1 rounded-lg bg-raised/60 p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.label}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-md px-2 py-0.5 text-xs font-semibold transition ${
                r.label === range.label ? "bg-brand text-white" : "text-fg-muted hover:text-fg"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="mb-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <div>
          <span className="font-mono text-2xl font-semibold text-fg">
            {formatCurrency(summary.equity)}
          </span>{" "}
          <DeltaBadge value={summary.totalPnlPct} pct />
        </div>
        {summary.alphaPct !== undefined && (
          <div className="flex items-center gap-1.5 text-xs text-fg-muted">
            <span className="inline-block h-0.5 w-4 border-t border-dashed border-fg-subtle" />
            <Term id="benchmark">benchmark</Term> · <Term id="alpha">alpha</Term>
            <span className={summary.alphaPct >= 0 ? "text-gain" : "text-loss"}>
              {formatSignedPct(summary.alphaPct)}
            </span>
          </div>
        )}
      </div>

      <AreaChart points={points} height={200} />

      <h4 className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
        Open positions
      </h4>
      <div className="overflow-hidden rounded-lg border border-edge/60">
        <table className="w-full text-sm">
          <thead className="bg-raised/50 text-left text-xs text-fg-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Symbol</th>
              <th className="px-3 py-2 font-medium">Side</th>
              <th className="px-3 py-2 text-right font-medium">Mkt value</th>
              <th className="px-3 py-2 text-right font-medium">Unrealized</th>
            </tr>
          </thead>
          <tbody>
            {positions.map((p) => (
              <tr key={p.id} className="border-t border-edge/40">
                <td className="px-3 py-2 font-mono font-semibold text-fg">{p.symbol}</td>
                <td className="px-3 py-2">
                  <Pill
                    className={
                      p.quantity >= 0
                        ? "bg-gain/15 text-gain ring-1 ring-gain/30"
                        : "bg-loss/15 text-loss ring-1 ring-loss/30"
                    }
                  >
                    {p.quantity >= 0 ? "LONG" : "SHORT"} {Math.abs(p.quantity)}
                  </Pill>
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-fg">
                  {formatCurrency(p.marketValue)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  <DeltaBadge value={p.unrealizedPnl} currency />
                  <span className="ml-1 text-xs" style={{ color: SEMANTIC.fgSubtle }}>
                    ({formatSignedPct(p.unrealizedPnlPct)})
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
