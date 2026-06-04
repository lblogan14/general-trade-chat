import type { DashboardSnapshot } from "@gtas/shared";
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
        return generateDashboard(seed, Date.now(), realRun);
      } catch {
        // Backend unreachable → offline demo data.
        return generateDashboard(seed);
      }
    },
  });
}
