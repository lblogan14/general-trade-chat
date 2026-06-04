import type { Scope } from "@gtas/shared";

interface Props {
  scope: Scope;
  generatedAt: string;
  agentMode: "stub" | "live";
  isRunning: boolean;
  onRun: () => void;
}

export function TopBar({ scope, generatedAt, agentMode, isRunning, onRun }: Props) {
  const asOf = new Date(generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <header className="sticky top-0 z-10 border-b border-edge/60 bg-canvas/80 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div>
          <h1 className="text-lg font-semibold text-fg">Trading Agent Swarm — Control Center</h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gain" /> as of {asOf}
            </span>
            <span aria-hidden>·</span>
            <span className="rounded bg-raised/70 px-1.5 py-0.5 font-mono">
              {agentMode === "stub" ? "demo data" : "live"}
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
    </header>
  );
}
