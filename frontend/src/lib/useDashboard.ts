import type { DashboardSnapshot, Quote } from "@gtas/shared";
import { useQuery } from "@tanstack/react-query";
import { generateDashboard } from "../mock/dashboard";
import { api } from "./api";

/**
 * Dashboard data source. Fetches the backend's real runs and uses the most
 * recent one (real Gemini recommendations + agent reasoning) as the live
 * recommendation set; the paper-trading layer (positions, equity, predictions)
 * is simulated on top, seeded by the real run id. If the backend is
 * unreachable, falls back to a fully offline mock so the UI still renders.
 */
export function useDashboard(seed: number) {
  return useQuery<DashboardSnapshot>({
    queryKey: ["dashboard", seed],
    queryFn: async () => {
      try {
        const { runs } = await api.listRuns();
        const realRun = runs.find((r) => r.recommendations.length > 0);
        const symbols = realRun?.scope.symbols ?? [];
        // Fetch real quotes + news in parallel; each fails soft to empty.
        const [quotesRes, newsRes] = await Promise.all([
          symbols.length ? api.getQuotes(symbols).catch(() => ({ quotes: [] })) : { quotes: [] },
          symbols.length ? api.getNews(symbols).catch(() => ({ news: [] })) : { news: [] },
        ]);
        const quotes = new Map<string, Quote>(quotesRes.quotes.map((q) => [q.symbol, q]));
        return generateDashboard(seed, Date.now(), realRun, quotes, newsRes.news);
      } catch {
        // Backend unreachable → offline demo data.
        return generateDashboard(seed);
      }
    },
  });
}
