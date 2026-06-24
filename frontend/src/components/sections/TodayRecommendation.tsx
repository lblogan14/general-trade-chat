import type { NewsItem, RecommendationRun, UserAction } from "@gtas/shared";
import { useState } from "react";
import { actionStyle, agreementLabel, convictionPercent } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { AGENT_COLORS, AGENT_LABELS, confidenceColor } from "../../lib/palette";
import { Meter } from "../charts/Meter";
import { FeedbackButtons } from "../FeedbackButtons";
import { DirectionTag, Pill } from "../ui/Badges";
import { Panel } from "../ui/Panel";
import { Term } from "../ui/Term";

interface Props {
  run: RecommendationRun;
  news: NewsItem[];
  /** True when `run` is a real persisted run — feedback requires one. */
  live?: boolean;
  onLogDecision?: (symbol: string, action: UserAction, note?: string) => void;
}

const YOUR_CALL: { action: UserAction; label: string; cls: string }[] = [
  { action: "followed", label: "✓ Follow", cls: "hover:border-gain/60 hover:text-gain" },
  { action: "watchlist", label: "👁 Watch", cls: "hover:border-warn/60 hover:text-warn" },
  { action: "dismissed", label: "✕ Dismiss", cls: "hover:border-loss/60 hover:text-loss" },
];

const AGREEMENT_STYLE: Record<string, string> = {
  unanimous: "bg-gain/15 text-gain ring-1 ring-gain/30",
  majority: "bg-info/15 text-info ring-1 ring-info/30",
  split: "bg-warn/15 text-warn ring-1 ring-warn/30",
  contested: "bg-loss/15 text-loss ring-1 ring-loss/30",
};

export function TodayRecommendation({ run, news, live = false, onLogDecision }: Props) {
  const sorted = [...run.recommendations].sort((a, b) => b.conviction - a.conviction);
  const [selected, setSelected] = useState(sorted[0]?.symbol ?? "");
  const [expanded, setExpanded] = useState(true);
  // Per-symbol: what was logged (action + the note as it was at logging time)
  // and the in-progress note draft — switching tabs must not leak either.
  const [logged, setLogged] = useState<Record<string, { action: UserAction; note?: string }>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const rec = sorted.find((r) => r.symbol === selected) ?? sorted[0];
  if (!rec) return null;

  const note = notes[rec.symbol] ?? "";
  const loggedRec = logged[rec.symbol];

  const sources = news.filter((n) => n.symbols.includes(rec.symbol)).slice(0, 4);

  return (
    <Panel
      id="today"
      title="Today's Recommendation"
      icon="🎯"
      subtitle="Synthesized swarm verdict — drill in to see how we got here"
      help={sectionHelp.today}
      className="lg:col-span-2"
    >
      {/* Symbol tabs */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {sorted.map((r) => (
          <button
            key={r.symbol}
            type="button"
            onClick={() => setSelected(r.symbol)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              r.symbol === rec.symbol
                ? "bg-raised text-fg ring-1 ring-brand/50"
                : "text-fg-muted hover:bg-raised/60"
            }`}
          >
            {r.symbol}
          </button>
        ))}
      </div>

      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="font-mono text-3xl font-bold text-fg">{rec.symbol}</h3>
            <Pill className={`text-sm uppercase ${actionStyle(rec.action)}`}>{rec.action}</Pill>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Pill className={AGREEMENT_STYLE[rec.agentAgreement] ?? ""}>
              {agreementLabel(rec.agentAgreement)}
            </Pill>
            <span className="text-xs text-fg-muted capitalize">{rec.timeHorizon} horizon</span>
          </div>
        </div>
        <div className="w-40 shrink-0">
          <div className="flex justify-between text-xs text-fg-muted">
            <Term id="conviction">Conviction</Term>
            <span className="font-mono text-fg">{convictionPercent(rec.conviction)}%</span>
          </div>
          <div className="mt-1">
            <Meter value={rec.conviction} color={confidenceColor(rec.conviction)} height={10} />
          </div>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-fg">{rec.summary}</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-gain">Key drivers</h4>
          <ul className="mt-1.5 space-y-1 text-sm text-fg">
            {rec.keyDrivers.map((d) => (
              <li key={d} className="flex gap-2">
                <span className="text-gain" aria-hidden>
                  ▲
                </span>
                {d}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-loss">
            Risks / counter-thesis
          </h4>
          <ul className="mt-1.5 space-y-1 text-sm text-fg-muted">
            {rec.risks.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="text-loss" aria-hidden>
                  ▼
                </span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* How we got here */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="mt-4 flex w-full items-center justify-between rounded-lg bg-raised/50 px-3 py-2 text-xs font-semibold text-fg-muted transition hover:bg-raised"
      >
        <span>▸ How we got here — {rec.signals.length} agent signals</span>
        <span aria-hidden>{expanded ? "−" : "+"}</span>
      </button>

      {expanded && (
        <ul className="mt-2 space-y-2">
          {rec.signals.map((s) => (
            <li key={s.agent} className="rounded-lg border border-edge/60 bg-canvas/40 p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold text-fg">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: AGENT_COLORS[s.agent] }}
                    aria-hidden
                  />
                  {AGENT_LABELS[s.agent]}
                </span>
                <span className="flex items-center gap-2">
                  <DirectionTag direction={s.direction} />
                  <span className="font-mono text-xs text-fg-muted">
                    {Math.round(s.confidence * 100)}%
                  </span>
                </span>
              </div>
              <div className="mt-1.5">
                <Meter value={s.confidence} color={confidenceColor(s.confidence)} height={5} />
              </div>
              <p className="mt-1.5 text-xs text-fg-muted">{s.rationale}</p>
            </li>
          ))}
        </ul>
      )}

      {/* Source chips */}
      {sources.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Sources</h4>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sources.map((n) => (
              <a
                key={n.id}
                href={n.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-edge bg-raised/50 px-2 py-0.5 text-xs text-fg-muted transition hover:border-brand/50 hover:text-fg"
              >
                <span aria-hidden>🔗</span>
                {n.source}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Log the user's decision — feeds the historical user data in "My Decisions". */}
      <div className="mt-4 border-t border-edge/60 pt-3">
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-muted">
          Your call on {rec.symbol}
        </h4>
        {loggedRec ? (
          <p className="text-sm text-gain">
            ✓ Logged <span className="font-semibold">{loggedRec.action}</span>
            {loggedRec.note && <span className="text-fg-muted"> — “{loggedRec.note}”</span>} — saved
            to My Decisions.
          </p>
        ) : (
          <>
            <input
              type="text"
              value={note}
              onChange={(e) => setNotes((prev) => ({ ...prev, [rec.symbol]: e.target.value }))}
              placeholder="Optional note / reason (helps train future runs)…"
              className="mb-2 w-full rounded-lg border border-edge bg-canvas/60 px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-subtle focus:border-brand/50 focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              {YOUR_CALL.map((c) => (
                <button
                  key={c.action}
                  type="button"
                  onClick={() => {
                    const trimmed = note.trim() || undefined;
                    onLogDecision?.(rec.symbol, c.action, trimmed);
                    setLogged((prev) => ({
                      ...prev,
                      [rec.symbol]: { action: c.action, note: trimmed },
                    }));
                    setNotes((prev) => ({ ...prev, [rec.symbol]: "" }));
                  }}
                  className={`rounded-lg border border-edge bg-raised/40 px-3 py-1.5 text-sm font-medium text-fg-muted transition ${c.cls}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Feedback needs a persisted run id; on demo data the POST would 404. */}
      {live ? (
        <FeedbackButtons key={`${run.id}-${rec.symbol}`} runId={run.id} symbol={rec.symbol} />
      ) : (
        <p className="mt-3 text-xs text-fg-subtle">
          Rating is available once a real swarm run is loaded (demo data can't be rated).
        </p>
      )}
    </Panel>
  );
}
