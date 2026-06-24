import type { DecisionEntry } from "@gtas/shared";
import { actionStyle, formatCurrency, relativeTime } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { SEMANTIC } from "../../lib/palette";
import { DeltaBadge, Pill, StatusBadge } from "../ui/Badges";
import { Panel } from "../ui/Panel";

/** Timeline dot color by decision status, from the shared semantic palette. */
const STATUS_DOT: Record<string, string> = {
  open: SEMANTIC.info,
  closed: SEMANTIC.fgSubtle,
};

export function DecisionJournal({
  decisions,
  now = Date.now(),
}: {
  decisions: DecisionEntry[];
  now?: number;
}) {
  return (
    <Panel
      id="journal"
      title="Swarm Journal"
      icon="📓"
      subtitle="What the swarm decided, when, and why"
      help={sectionHelp.journal}
      className="lg:col-span-2"
    >
      <ol className="relative space-y-3 border-l border-edge/60 pl-4">
        {decisions.map((d) => (
          <li key={d.id} className="relative">
            <span
              className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-canvas"
              style={{ background: STATUS_DOT[d.status] ?? SEMANTIC.edge }}
              aria-hidden
            />
            <div className="rounded-xl border border-edge/60 bg-canvas/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-fg">{d.symbol}</span>
                  <Pill className={`uppercase ${actionStyle(d.action)}`}>{d.action}</Pill>
                  <StatusBadge status={d.status} />
                </div>
                <span className="text-xs text-fg-subtle">{relativeTime(d.timestamp, now)}</span>
              </div>
              <p className="mt-1.5 text-sm text-fg-muted">{d.headline}</p>
              <div className="mt-2 flex items-center gap-4 text-xs">
                <span className="text-fg-subtle">
                  Allocated{" "}
                  <span className="font-mono text-fg">
                    {d.allocatedCapital > 0 ? formatCurrency(d.allocatedCapital) : "—"}
                  </span>
                </span>
                {d.realizedPnl !== undefined && (
                  <span className="text-fg-subtle">
                    Realized <DeltaBadge value={d.realizedPnl} currency />
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
