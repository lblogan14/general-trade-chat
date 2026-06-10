import { DISCLAIMER, defaultScope, type UserAction, type UserDecision } from "@gtas/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { MobileNav } from "./components/layout/MobileNav";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { AgentSwarm } from "./components/sections/AgentSwarm";
import { DataAnalysis } from "./components/sections/DataAnalysis";
import { DecisionJournal } from "./components/sections/DecisionJournal";
import { KpiStrip } from "./components/sections/KpiStrip";
import { Learn } from "./components/sections/Learn";
import { MarketData } from "./components/sections/MarketData";
import { NewsFeed } from "./components/sections/NewsFeed";
import { Performance } from "./components/sections/Performance";
import { Predictions } from "./components/sections/Predictions";
import { TodayRecommendation } from "./components/sections/TodayRecommendation";
import { UserDecisions } from "./components/sections/UserDecisions";
import { Watchlist } from "./components/sections/Watchlist";
import { Tour } from "./components/Tour";
import { DashboardSkeleton } from "./components/ui/Skeleton";
import { api } from "./lib/api";
import { useDashboard } from "./lib/useDashboard";
import { useHashView } from "./lib/useHashView";

export function App() {
  const [seed, setSeed] = useState(1);
  const [view, navigate] = useHashView();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
  const queryClient = useQueryClient();
  // Reflects whether the backend is reachable and in which mode (live vs stub).
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });

  // "Run swarm now" triggers a real backend run (live Gemini). When the backend
  // is unreachable, fall back to reshuffling the local demo data.
  const runMutation = useMutation({
    mutationFn: () => api.triggerRun({ scope: defaultScope }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    onError: () => setSeed((s) => s + 1),
  });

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
  // Single shared "now" so relative times are consistent across the dashboard.
  const nowMs = data ? new Date(data.generatedAt).getTime() : Date.now();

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
            <NewsFeed news={data.news} now={nowMs} />
            <Predictions stats={data.predictionStats} predictions={data.predictions} />
            <DataAnalysis positions={data.positions} news={data.news} />
            <DecisionJournal decisions={data.decisions} now={nowMs} />
          </div>
        </>
      );
    }

    // Focused single-section views. Panels' grid span classes are inert here.
    switch (view) {
      case "watchlist":
        return <Watchlist />;
      case "market":
        return <MarketData />;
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
        return <DecisionJournal decisions={data.decisions} now={nowMs} />;
      case "decisions":
        return <UserDecisions decisions={allUserDecisions} now={nowMs} />;
      case "news":
        return <NewsFeed news={data.news} now={nowMs} />;
      case "learn":
        return <Learn />;
      default:
        return null;
    }
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar active={view} onSelect={navigate} />
      <MobileNav
        open={mobileNavOpen}
        active={view}
        onSelect={navigate}
        onClose={() => setMobileNavOpen(false)}
      />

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
          agentMode={healthQuery.data?.agentMode ?? "stub"}
          isRunning={runMutation.isPending || isFetching}
          onRun={() => runMutation.mutate()}
          onStartTour={() => setTourOpen(true)}
          onOpenLearn={() => navigate("learn")}
          onMenuToggle={() => setMobileNavOpen(true)}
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
