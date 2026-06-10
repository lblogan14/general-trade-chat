import type { UserAction, UserDecision } from "@gtas/shared";
import {
  actionStyle,
  formatPct,
  formatSignedCurrency,
  relativeTime,
  trendTextClass,
} from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { Pill } from "../ui/Badges";
import { Panel } from "../ui/Panel";

const USER_ACTION_STYLE: Record<UserAction, string> = {
  followed: "bg-gain/15 text-gain ring-1 ring-gain/30",
  adjusted: "bg-info/15 text-info ring-1 ring-info/30",
  watchlist: "bg-warn/15 text-warn ring-1 ring-warn/30",
  dismissed: "bg-edge/60 text-fg-subtle ring-1 ring-edge",
};

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-edge/60 bg-canvas/40 p-3">
      <p className="text-xs uppercase tracking-wide text-fg-muted">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold text-fg">{value}</p>
      {hint && <p className="text-xs text-fg-subtle">{hint}</p>}
    </div>
  );
}

export function UserDecisions({
  decisions,
  now = Date.now(),
}: {
  decisions: UserDecision[];
  now?: number;
}) {
  const total = decisions.length;
  const acted = decisions.filter((d) => d.userAction === "followed" || d.userAction === "adjusted");
  const followRate = total ? acted.length / total : 0;
  const resolved = acted.filter((d) => d.outcome !== "pending");
  const wins = resolved.filter((d) => d.outcome === "win").length;
  const winRate = resolved.length ? wins / resolved.length : 0;
  const dismissed = decisions.filter((d) => d.userAction === "dismissed").length;

  // Group by day, newest first.
  const sorted = [...decisions].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const byDate = new Map<string, UserDecision[]>();
  for (const d of sorted) {
    const list = byDate.get(d.date) ?? [];
    list.push(d);
    byDate.set(d.date, list);
  }

  return (
    <Panel
      id="decisions"
      title="My Decisions"
      icon="🧾"
      subtitle="Your daily calls on the swarm's recommendations — this history personalizes future runs"
      help={sectionHelp.decisions}
    >
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Decisions" value={`${total}`} hint="logged" />
        <Stat label="Follow rate" value={formatPct(followRate)} hint={`${acted.length} acted on`} />
        <Stat
          label="Win rate"
          value={formatPct(winRate)}
          hint={`${wins}/${resolved.length} resolved`}
        />
        <Stat label="Dismissed" value={`${dismissed}`} hint="passed on" />
      </div>

      <div className="space-y-4">
        {[...byDate.entries()].map(([date, items]) => (
          <div key={date}>
            <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
              {date}
            </h4>
            <ul className="space-y-1.5">
              {items.map((d) => (
                <li
                  key={d.id}
                  className="rounded-lg border border-edge/50 bg-canvas/40 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-fg">{d.symbol}</span>
                    <Pill className={`uppercase ${actionStyle(d.recommendedAction)}`}>
                      {d.recommendedAction}
                    </Pill>
                    <span aria-hidden className="text-fg-subtle">
                      →
                    </span>
                    <Pill className={USER_ACTION_STYLE[d.userAction]}>{d.userAction}</Pill>

                    <span className="ml-auto flex items-center gap-3">
                      {d.realizedPnl !== undefined && (
                        <span className={`font-mono text-xs ${trendTextClass(d.realizedPnl)}`}>
                          {formatSignedCurrency(d.realizedPnl)}
                        </span>
                      )}
                      {d.outcome !== "pending" ? (
                        <span
                          className={d.outcome === "win" ? "text-gain" : "text-loss"}
                          aria-hidden
                        >
                          {d.outcome === "win" ? "✓" : "✕"}
                        </span>
                      ) : (
                        <span className="text-xs text-fg-subtle">
                          {relativeTime(d.timestamp, now)}
                        </span>
                      )}
                    </span>
                  </div>
                  {d.note && <p className="mt-1 text-xs italic text-fg-muted">“{d.note}”</p>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}
