import type { NewsItem, Position } from "@gtas/shared";
import { formatPct } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { CATEGORICAL, SENTIMENT_HEX } from "../../lib/palette";
import { Donut } from "../charts/Donut";
import { Panel } from "../ui/Panel";

interface Props {
  positions: Position[];
  news: NewsItem[];
}

export function DataAnalysis({ positions, news }: Props) {
  const totalValue = positions.reduce((s, p) => s + Math.abs(p.marketValue), 0) || 1;
  const allocation = positions.map((p, i) => ({
    label: p.symbol,
    value: Math.abs(p.marketValue),
    color: CATEGORICAL[i % CATEGORICAL.length] as string,
  }));

  const counts = { bullish: 0, neutral: 0, bearish: 0 };
  for (const n of news) counts[n.sentiment]++;
  const totalNews = news.length || 1;
  const sentiments = [
    { label: "Bullish", value: counts.bullish, color: SENTIMENT_HEX.bullish },
    { label: "Neutral", value: counts.neutral, color: SENTIMENT_HEX.neutral },
    { label: "Bearish", value: counts.bearish, color: SENTIMENT_HEX.bearish },
  ];

  return (
    <Panel
      id="analysis"
      title="Data Analysis"
      icon="🔬"
      subtitle="Allocation & aggregate sentiment"
      help={sectionHelp.analysis}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col items-center">
          <Donut segments={allocation} centerLabel={`${positions.length}`} centerSub="positions" />
          <ul className="mt-3 w-full space-y-1">
            {allocation.map((a) => (
              <li key={a.label} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-fg">
                  <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
                  {a.label}
                </span>
                <span className="font-mono text-fg-muted">{formatPct(a.value / totalValue)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
            News sentiment ({news.length} items)
          </h4>
          <div
            className="flex h-3 w-full overflow-hidden rounded-full"
            role="img"
            aria-label={`News sentiment: ${sentiments.map((s) => `${s.value} ${s.label}`).join(", ")}`}
          >
            {sentiments.map(
              (s) =>
                s.value > 0 && (
                  <div
                    key={s.label}
                    style={{ width: `${(s.value / totalNews) * 100}%`, background: s.color }}
                    title={`${s.label}: ${s.value}`}
                  />
                ),
            )}
          </div>
          <ul className="mt-3 space-y-2">
            {sentiments.map((s) => (
              <li key={s.label} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-fg">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="font-mono text-fg-muted">
                  {s.value} · {formatPct(s.value / totalNews)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Panel>
  );
}
