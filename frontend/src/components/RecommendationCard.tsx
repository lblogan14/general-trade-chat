import type { Recommendation } from "@gtas/shared";
import { actionStyle, agreementLabel, convictionPercent } from "../lib/format";
import { FeedbackButtons } from "./FeedbackButtons";

interface Props {
  runId: string;
  recommendation: Recommendation;
}

export function RecommendationCard({ runId, recommendation: rec }: Props) {
  return (
    <article className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <header className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">{rec.symbol}</h3>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${actionStyle(rec.action)}`}
        >
          {rec.action}
        </span>
      </header>

      <div className="mt-3">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span>Conviction</span>
          <span>
            {convictionPercent(rec.conviction)}% · {agreementLabel(rec.agentAgreement)}
          </span>
        </div>
        <div className="mt-1 h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-700">
          <div
            className="h-2 rounded-full bg-blue-600"
            style={{ width: `${convictionPercent(rec.conviction)}%` }}
          />
        </div>
      </div>

      <p className="mt-3 text-sm">{rec.summary}</p>

      {rec.keyDrivers.length > 0 && (
        <section className="mt-3">
          <h4 className="text-xs font-semibold uppercase text-zinc-500">Key drivers</h4>
          <ul className="mt-1 list-inside list-disc text-sm">
            {rec.keyDrivers.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </section>
      )}

      {rec.risks.length > 0 && (
        <section className="mt-3">
          <h4 className="text-xs font-semibold uppercase text-zinc-500">Risks</h4>
          <ul className="mt-1 list-inside list-disc text-sm text-zinc-600 dark:text-zinc-400">
            {rec.risks.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      )}

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs font-semibold uppercase text-zinc-500">
          Agent signals ({rec.signals.length})
        </summary>
        <ul className="mt-2 space-y-1">
          {rec.signals.map((s) => (
            <li key={s.agent} className="flex justify-between gap-2">
              <span className="font-medium capitalize">{s.agent}</span>
              <span className="text-zinc-500">
                {s.direction} · {Math.round(s.confidence * 100)}%
              </span>
            </li>
          ))}
        </ul>
      </details>

      <FeedbackButtons runId={runId} symbol={rec.symbol} />
    </article>
  );
}
