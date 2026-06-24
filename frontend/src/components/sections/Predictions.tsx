import type { Prediction, PredictionStats } from "@gtas/shared";
import { formatPct, formatSignedPct } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { AGENT_COLORS, AGENT_LABELS } from "../../lib/palette";
import { Meter } from "../charts/Meter";
import { Scatter, type ScatterPoint } from "../charts/Scatter";
import { StatusBadge } from "../ui/Badges";
import { Panel } from "../ui/Panel";

interface Props {
  stats: PredictionStats;
  predictions: Prediction[];
}

export function Predictions({ stats, predictions }: Props) {
  const graded = predictions.filter(
    (p) => p.realizedReturn !== undefined && (p.status === "correct" || p.status === "incorrect"),
  );
  const scatterPoints: ScatterPoint[] = graded.map((p) => ({
    id: p.id,
    label: p.symbol,
    predicted: (p.direction === "long" ? 1 : -1) * p.confidence * 0.08,
    actual: p.realizedReturn ?? 0,
    correct: p.status === "correct",
  }));

  // "Recent calls" = the most recently made predictions (not array order, which
  // leads with the ungraded/pending ones).
  const recentCalls = [...predictions]
    .sort((a, b) => b.predictedAt.localeCompare(a.predictedAt))
    .slice(0, 4);

  return (
    <Panel
      id="predictions"
      title="Predictions Tracker"
      icon="🎲"
      subtitle="Predicted vs actual, graded against the market"
      help={sectionHelp.predictions}
      className="lg:col-span-2"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-2 flex items-baseline gap-3">
            <span className="font-mono text-3xl font-bold text-fg">
              {formatPct(stats.accuracy)}
            </span>
            <span className="text-xs text-fg-muted">
              {stats.correct}/{stats.graded} correct · avg{" "}
              <span className={stats.avgReturn >= 0 ? "text-gain" : "text-loss"}>
                {formatSignedPct(stats.avgReturn)}
              </span>
            </span>
          </div>
          <Scatter points={scatterPoints} />
          <div className="mt-2 flex gap-4 text-xs text-fg-muted">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-up" /> correct
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-down" /> miss
            </span>
            <span>dashed = perfect calibration</span>
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Accuracy by agent
          </h4>
          <div className="space-y-2">
            {stats.byAgent.map((a) => (
              <div key={a.agent}>
                <div className="flex justify-between text-xs">
                  <span className="text-fg">{AGENT_LABELS[a.agent]}</span>
                  <span className="font-mono text-fg-muted">
                    {formatPct(a.accuracy)} · {a.graded}
                  </span>
                </div>
                <Meter value={a.accuracy} color={AGENT_COLORS[a.agent]} height={6} />
              </div>
            ))}
          </div>

          <h4 className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Recent calls
          </h4>
          <ul className="space-y-1.5">
            {recentCalls.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-lg bg-canvas/40 px-2.5 py-1.5 text-sm"
              >
                <span className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-fg">{p.symbol}</span>
                  <span className="text-xs text-fg-subtle capitalize">{p.direction}</span>
                </span>
                <span className="flex items-center gap-2">
                  {p.realizedReturn !== undefined && (
                    <span
                      className={`font-mono text-xs ${p.realizedReturn >= 0 ? "text-gain" : "text-loss"}`}
                    >
                      {formatSignedPct(p.realizedReturn)}
                    </span>
                  )}
                  <StatusBadge status={p.status} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Panel>
  );
}
