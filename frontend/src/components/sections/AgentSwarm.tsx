import type { AgentKind, PredictionStats, RecommendationRun } from "@gtas/shared";
import { formatPct } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { AGENT_COLORS, AGENT_LABELS, confidenceColor } from "../../lib/palette";
import { Meter } from "../charts/Meter";
import { DirectionTag, Pill } from "../ui/Badges";
import { Panel } from "../ui/Panel";

interface Props {
  run: RecommendationRun;
  stats: PredictionStats;
}

const DIRECTION_SCORE = { long: 1, short: -1, neutral: 0 } as const;

/** Treats each agent like a track-record "profile" card (eToro-style). */
export function AgentSwarm({ run, stats }: Props) {
  const agents: AgentKind[] = ["technical", "social", "search"];

  return (
    <Panel
      id="agents"
      title="Agent Swarm"
      icon="🧠"
      subtitle="Each specialist's current stance & track record"
      help={sectionHelp.agents}
    >
      <div className="space-y-3">
        {agents.map((agent) => {
          const signals = run.recommendations.flatMap((r) =>
            r.signals.filter((s) => s.agent === agent),
          );
          const avgConf = signals.reduce((s, x) => s + x.confidence, 0) / (signals.length || 1);
          const weight = signals.reduce((s, x) => s + x.confidence, 0) || 1;
          const net =
            signals.reduce((s, x) => s + DIRECTION_SCORE[x.direction] * x.confidence, 0) / weight;
          const agentStats = stats.byAgent.find((a) => a.agent === agent);
          const longs = signals.filter((s) => s.direction === "long").length;
          const shorts = signals.filter((s) => s.direction === "short").length;

          return (
            <div
              key={agent}
              className="rounded-xl border border-edge/60 bg-canvas/40 p-3"
              style={{ borderLeftColor: AGENT_COLORS[agent], borderLeftWidth: 3 }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: AGENT_COLORS[agent] }}
                    aria-hidden
                  />
                  <span className="text-sm font-semibold text-fg">{AGENT_LABELS[agent]}</span>
                  <Pill className="bg-gain/10 text-gain ring-1 ring-gain/20">● active</Pill>
                </div>
                <DirectionTag direction={net > 0.1 ? "long" : net < -0.1 ? "short" : "neutral"} />
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="font-mono text-sm font-semibold text-fg">{formatPct(avgConf)}</p>
                  <p className="text-[10px] uppercase text-fg-subtle">confidence</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold text-fg">
                    {agentStats ? formatPct(agentStats.accuracy) : "—"}
                  </p>
                  <p className="text-[10px] uppercase text-fg-subtle">accuracy</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold text-fg">
                    <span className="text-gain">{longs}L</span> /{" "}
                    <span className="text-loss">{shorts}S</span>
                  </p>
                  <p className="text-[10px] uppercase text-fg-subtle">stance</p>
                </div>
              </div>

              <div className="mt-2">
                <Meter value={avgConf} color={confidenceColor(avgConf)} height={5} />
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
