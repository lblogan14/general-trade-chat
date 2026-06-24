import type { DashboardSnapshot, Quote, RecommendationRun } from "@gtas/shared";
import { useQuery } from "@tanstack/react-query";
import { generateDashboard } from "../mock/dashboard";
import { api } from "./api";

/** Fixed anchor for demo-only timestamps (2026-01-01), so they're seed-stable. */
const MOCK_EPOCH = Date.parse("2026-01-01T00:00:00.000Z");

/**
 * Dashboard data source. Fetches the backend's real runs and uses the most
 * recent one (real recommendations + agent reasoning) as the live
 * recommendation set; the paper-trading layer (positions, equity, predictions)
 * is simulated on top, seeded by the real run id.
 *
 * `manualRun` is a run returned directly by "Run swarm now" — preferred when it
 * is newer than anything `listRuns` knows about, so a triggered run shows up
 * even when persistence is unavailable (no database).
 *
 * Only the run fetch falls back; when no real run is available the snapshot is
 * fabricated demo data and carries `source: "mock"` so the UI can disclose it.
 */
export function useDashboard(seed: number, manualRun?: RecommendationRun) {
  return useQuery<DashboardSnapshot>({
    queryKey: ["dashboard", seed, manualRun?.id ?? null],
    queryFn: async () => {
      let fetched: RecommendationRun | undefined;
      try {
        const { runs } = await api.listRuns();
        fetched = runs.find((r) => r.recommendations.length > 0);
      } catch {
        // Backend unreachable — fall through to manualRun / mock below.
      }

      let realRun = fetched;
      if (
        manualRun &&
        manualRun.recommendations.length > 0 &&
        (!fetched || new Date(manualRun.createdAt) >= new Date(fetched.createdAt))
      ) {
        realRun = manualRun;
      }

      const symbols = realRun?.scope.symbols ?? [];
      // Fetch real quotes + news in parallel; each fails soft to empty.
      const [quotesRes, newsRes] = await Promise.all([
        symbols.length ? api.getQuotes(symbols).catch(() => ({ quotes: [] })) : { quotes: [] },
        symbols.length ? api.getNews(symbols).catch(() => ({ news: [] })) : { news: [] },
      ]);
      const quotes = new Map<string, Quote>(quotesRes.quotes.map((q) => [q.symbol, q]));
      // Live data uses wall-clock time (real run timestamps drive the snapshot).
      // Pure demo data uses a seed-stable anchor so refetching the same seed
      // doesn't flicker relative times ("3m ago" → "4m ago") with no new data.
      const now = realRun ? Date.now() : MOCK_EPOCH + seed * 60_000;
      return generateDashboard(seed, now, realRun, quotes, newsRes.news);
    },
  });
}
