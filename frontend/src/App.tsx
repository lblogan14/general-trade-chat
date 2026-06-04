import { DISCLAIMER, type UserAction, type UserDecision } from "@gtas/shared";
import { useState } from "react";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { AgentSwarm } from "./components/sections/AgentSwarm";
import { DataAnalysis } from "./components/sections/DataAnalysis";
import { DecisionJournal } from "./components/sections/DecisionJournal";
import { KpiStrip } from "./components/sections/KpiStrip";
import { Learn } from "./components/sections/Learn";
import { NewsFeed } from "./components/sections/NewsFeed";
import { Performance } from "./components/sections/Performance";
import { Predictions } from "./components/sections/Predictions";
import { TodayRecommendation } from "./components/sections/TodayRecommendation";
import { UserDecisions } from "./components/sections/UserDecisions";
import { Tour } from "./components/Tour";
import { DashboardSkeleton } from "./components/ui/Skeleton";
import { useDashboard } from "./lib/useDashboard";
import { useHashView } from "./lib/useHashView";

export function App() {
  const [seed, setSeed] = useState(1);
  const [view, navigate] = useHashView();
  // Decisions the user logs this session, prepended to the mock history.
  const [logged, setLogged] = useState<UserDecision[]>([]);
  // Show the orientation tour on first visit (dismissible; re-launch from Help).
  const [tourOpen, setTourOpen] = useState(() => {
    try {
      return !localStorage.getItem("gtas_tour_seen");
    } catch {
      return false;
    }
  });
  const { data, isLoading, isFetching } = useDashboard(seed);

  function closeTour() {
    setTourOpen(false);
    try {
      localStorage.setItem("gtas_tour_seen", "1");
    } catch {
      // ignore (private mode etc.)
    }
  }

  function logDecision(symbol: string, userAction: UserAction, note?: string) {
    if (!data) return;
    const rec = data.latestRun.recommendations.find((r) => r.symbol === symbol);
    setLogged((prev) => [
      {
        id: crypto.randomUUID(),
        date: new Date().toISOString().slice(0, 10),
        timestamp: new Date().toISOString(),
        runId: data.latestRun.id,
        symbol,
        recommendedAction: rec?.action ?? "hold",
        userAction,
        note: note?.trim() || undefined,
        outcome: "pending",
      },
      ...prev,
    ]);
  }

  const allUserDecisions = data ? [...logged, ...data.userDecisions] : [];

  const avgConfidence = data
    ? data.latestRun.recommendations
        .flatMap((r) => r.signals)
        .reduce((s, x, _, arr) => s + x.confidence / arr.length, 0)
    : 0;

  function renderView() {
    if (!data) return null;

    if (view === "today") {
      return (
        <>
          <KpiStrip
            summary={data.summary}
            allowance={data.allowance}
            equitySeries={data.equitySeries}
            avgConfidence={avgConfidence}
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <TodayRecommendation
              run={data.latestRun}
              news={data.news}
              onLogDecision={logDecision}
            />
            <AgentSwarm run={data.latestRun} stats={data.predictionStats} />
            <Performance
              summary={data.summary}
              equitySeries={data.equitySeries}
              positions={data.positions}
            />
            <NewsFeed news={data.news} />
            <Predictions stats={data.predictionStats} predictions={data.predictions} />
            <DataAnalysis positions={data.positions} news={data.news} />
            <DecisionJournal decisions={data.decisions} />
          </div>
        </>
      );
    }

    // Focused single-section views. Panels' grid span classes are inert here.
    switch (view) {
      case "agents":
        return <AgentSwarm run={data.latestRun} stats={data.predictionStats} />;
      case "performance":
        return (
          <Performance
            summary={data.summary}
            equitySeries={data.equitySeries}
            positions={data.positions}
          />
        );
      case "predictions":
        return <Predictions stats={data.predictionStats} predictions={data.predictions} />;
      case "analysis":
        return <DataAnalysis positions={data.positions} news={data.news} />;
      case "journal":
        return <DecisionJournal decisions={data.decisions} />;
      case "decisions":
        return <UserDecisions decisions={allUserDecisions} />;
      case "news":
        return <NewsFeed news={data.news} />;
      case "learn":
        return <Learn />;
      default:
        return null;
    }
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar active={view} onSelect={navigate} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          scope={
            data?.latestRun.scope ?? {
              symbols: [],
              assetClasses: [],
              strategies: [],
              timeHorizon: "swing",
            }
          }
          generatedAt={data?.generatedAt ?? new Date().toISOString()}
          agentMode="stub"
          isRunning={isFetching}
          onRun={() => setSeed((s) => s + 1)}
          onStartTour={() => setTourOpen(true)}
          onOpenLearn={() => navigate("learn")}
        />

        <main className="flex-1 space-y-4 p-5">
          {isLoading || !data ? <DashboardSkeleton /> : renderView()}

          <footer className="rounded-xl border border-edge/50 bg-surface/40 px-4 py-3 text-xs text-fg-subtle">
            ⚠️ {DISCLAIMER}
          </footer>
        </main>
      </div>

      <Tour open={tourOpen} onClose={closeTour} onNavigate={navigate} />
    </div>
  );
}
