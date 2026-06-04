import type { DailyAllowance, EquityPoint, PortfolioSummary } from "@gtas/shared";
import type { ReactNode } from "react";
import { formatCurrency, formatPct } from "../../lib/format";
import { SEMANTIC } from "../../lib/palette";
import { Sparkline } from "../charts/Sparkline";
import { DeltaBadge } from "../ui/Badges";
import { Term } from "../ui/Term";

interface Props {
  summary: PortfolioSummary;
  allowance: DailyAllowance;
  equitySeries: EquityPoint[];
  avgConfidence: number;
}

interface KpiCardProps {
  label: ReactNode;
  value: string;
  children?: ReactNode;
  accent?: string;
}

function KpiCard({ label, value, children, accent }: KpiCardProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-edge/70 bg-surface/80 p-4 shadow-lg shadow-black/20">
      {accent && (
        <span
          className="absolute inset-x-0 top-0 h-0.5"
          style={{ background: accent }}
          aria-hidden
        />
      )}
      <div className="text-xs font-medium uppercase tracking-wide text-fg-muted">{label}</div>
      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-fg">{value}</p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

export function KpiStrip({ summary, allowance, equitySeries, avgConfidence }: Props) {
  const equity = equitySeries.map((p) => p.equity);
  const usedPct = allowance.used / allowance.limit;

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      <KpiCard
        label={
          <>
            Today's <Term id="pnl">P&L</Term>
          </>
        }
        value={formatCurrency(summary.dayPnl)}
        accent={SEMANTIC.brand}
      >
        <DeltaBadge value={summary.dayPnlPct} pct />
      </KpiCard>

      <KpiCard
        label={<Term id="portfolio-value">Portfolio Value</Term>}
        value={formatCurrency(summary.equity)}
        accent={SEMANTIC.info}
      >
        <Sparkline data={equity} color={SEMANTIC.brand} height={28} />
      </KpiCard>

      <KpiCard
        label={<Term id="win-rate">Win Rate</Term>}
        value={formatPct(summary.winRate)}
        accent={SEMANTIC.gain}
      >
        <div className="text-xs text-fg-muted">
          Total <Term id="pnl">P&L</Term> <DeltaBadge value={summary.totalPnlPct} pct />
        </div>
      </KpiCard>

      <KpiCard
        label={<Term id="conviction">Avg Confidence</Term>}
        value={formatPct(avgConfidence)}
        accent={SEMANTIC.up}
      >
        <p className="text-xs text-fg-muted">
          across {summary.openPositions} open position{summary.openPositions === 1 ? "" : "s"}
        </p>
      </KpiCard>

      <KpiCard
        label={<Term id="daily-allowance">Daily Allowance</Term>}
        value={formatCurrency(allowance.remaining)}
        accent={SEMANTIC.down}
      >
        <div className="h-2 w-full overflow-hidden rounded-full bg-raised">
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.round(usedPct * 100)}%`,
              background: usedPct > 0.85 ? SEMANTIC.loss : SEMANTIC.down,
            }}
          />
        </div>
        <p className="mt-1 text-xs text-fg-muted">
          {formatPct(usedPct)} of {formatCurrency(allowance.limit)} used
        </p>
      </KpiCard>
    </div>
  );
}
