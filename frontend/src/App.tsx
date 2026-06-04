import { DISCLAIMER } from "@gtas/shared";
import { useQuery } from "@tanstack/react-query";
import { RecommendationCard } from "./components/RecommendationCard";
import { RunControls } from "./components/RunControls";
import { api } from "./lib/api";

export function App() {
  const runsQuery = useQuery({ queryKey: ["runs"], queryFn: api.listRuns });
  const latestRun = runsQuery.data?.runs[0];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold">Trading Agent Swarm</h1>
            <p className="text-sm text-zinc-500">
              Independent agents → one synthesized recommendation
            </p>
          </div>
          <RunControls />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {runsQuery.isLoading && <p className="text-zinc-500">Loading recommendations…</p>}
        {runsQuery.isError && (
          <p className="text-red-600">
            Could not reach the API. Is the backend running on its port?
          </p>
        )}

        {latestRun && (
          <>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-lg font-medium">Latest run</h2>
              <span className="text-sm text-zinc-500">
                {new Date(latestRun.createdAt).toLocaleString()} ·{" "}
                {latestRun.recommendations.length} symbol(s)
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {latestRun.recommendations.map((rec) => (
                <RecommendationCard key={rec.symbol} runId={latestRun.id} recommendation={rec} />
              ))}
            </div>
          </>
        )}

        {!runsQuery.isLoading && !latestRun && (
          <p className="text-zinc-500">
            No runs yet. Click <span className="font-medium">Run swarm now</span> to generate one.
          </p>
        )}
      </main>

      <footer className="mx-auto max-w-5xl px-6 py-8 text-xs text-zinc-400">{DISCLAIMER}</footer>
    </div>
  );
}
