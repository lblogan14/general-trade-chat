import type { Scope } from "@gtas/shared";
import { Popover } from "../ui/Popover";

interface Props {
  scope: Scope;
  generatedAt: string;
  agentMode: "stub" | "live";
  /** Whether the rendered recommendations are a real run or fabricated demo data. */
  dataSource: "live" | "mock";
  isRunning: boolean;
  onRun: () => void;
  onStartTour: () => void;
  onOpenLearn: () => void;
  onMenuToggle: () => void;
}

export function TopBar({
  scope,
  generatedAt,
  agentMode,
  dataSource,
  isRunning,
  onRun,
  onStartTour,
  onOpenLearn,
  onMenuToggle,
}: Props) {
  const asOf = new Date(generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <header className="sticky top-0 z-10 border-b border-edge/60 bg-canvas/80 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuToggle}
            aria-label="Open navigation"
            className="rounded-lg border border-edge bg-surface/80 px-2.5 py-1.5 text-fg-muted hover:text-fg lg:hidden"
          >
            ☰
          </button>
          <div>
            <h1 className="text-lg font-semibold text-fg">Trading Agent Swarm — Control Center</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gain" /> as of {asOf}
              </span>
              <span aria-hidden>·</span>
              {/* "live" only when the backend runs real agents AND the content
                  on screen is a real run — never label mock data as live. */}
              <span
                className={`rounded px-1.5 py-0.5 font-mono ${
                  agentMode === "live" && dataSource === "live"
                    ? "bg-raised/70"
                    : "bg-warn/15 text-warn ring-1 ring-warn/30"
                }`}
              >
                {agentMode === "live" && dataSource === "live" ? "live" : "demo data"}
              </span>
              <span aria-hidden>·</span>
              <span className="flex flex-wrap gap-1">
                {scope.symbols.map((s) => (
                  <span key={s} className="rounded bg-raised/70 px-1.5 py-0.5 font-mono">
                    {s}
                  </span>
                ))}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Popover
            label="Help and learning resources"
            align="right"
            triggerClassName="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface/80 px-3 py-2 text-sm font-medium text-fg-muted transition hover:border-brand/50 hover:text-fg"
            trigger={
              <>
                <span aria-hidden>❔</span>New here?
              </>
            }
          >
            {(close) => (
              <div>
                <p className="mb-2 font-semibold text-fg">Learning resources</p>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onStartTour();
                  }}
                  className="block w-full rounded-lg px-2 py-1.5 text-left text-sm text-fg-muted hover:bg-canvas/60 hover:text-fg"
                >
                  🧭 Take the 1-minute tour
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onOpenLearn();
                  }}
                  className="block w-full rounded-lg px-2 py-1.5 text-left text-sm text-fg-muted hover:bg-canvas/60 hover:text-fg"
                >
                  📚 Open the glossary (Learn)
                </button>
                <p className="mt-2 border-t border-edge/60 pt-2 text-xs text-fg-subtle">
                  Tip: tap any dotted word or “?” icon for a plain-English explanation.
                </p>
              </div>
            )}
          </Popover>

          <button
            type="button"
            onClick={onRun}
            disabled={isRunning}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-brand to-brand2 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-brand/30 transition hover:brightness-110 disabled:opacity-60"
          >
            <span aria-hidden className={isRunning ? "animate-spin" : ""}>
              {isRunning ? "◌" : "▸"}
            </span>
            {isRunning ? "Running swarm…" : "Run swarm now"}
          </button>
        </div>
      </div>
    </header>
  );
}
