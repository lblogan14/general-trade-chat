import type { DashboardSnapshot } from "@gtas/shared";
import { useQuery } from "@tanstack/react-query";
import { generateDashboard } from "../mock/dashboard";

/**
 * Dashboard data source. Currently backed by the deterministic mock generator
 * (frontend-first build). To wire the real backend later, swap the queryFn for
 * `api.getDashboard()` hitting `GET /api/dashboard` — the return type is the
 * same `DashboardSnapshot`.
 */
export function useDashboard(seed: number) {
  return useQuery<DashboardSnapshot>({
    queryKey: ["dashboard", seed],
    queryFn: async () => {
      // Small delay so loading skeletons are exercised on a fresh run.
      await new Promise((r) => setTimeout(r, 550));
      return generateDashboard(seed);
    },
  });
}
