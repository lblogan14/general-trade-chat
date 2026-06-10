import type {
  CandleRange,
  CandlesResponse,
  DiscoveredPatch,
  Feedback,
  FeedbackInput,
  HealthResponse,
  ListRunsResponse,
  NewsItem,
  Pool,
  PoolUpdateInput,
  QuotesResponse,
  RecommendationRun,
  TriggerRunInput,
} from "@gtas/shared";

const BASE = import.meta.env.VITE_API_BASE_URL ?? "";

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`${init?.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

/** Typed client over the backend API. Shapes come from @gtas/shared (single source of truth). */
export const api = {
  health: () => http<HealthResponse>("/api/health"),
  listRuns: () => http<ListRunsResponse>("/api/runs"),
  getQuotes: (symbols: string[]) =>
    http<QuotesResponse>(`/api/quotes?symbols=${encodeURIComponent(symbols.join(","))}`),
  getNews: (symbols: string[]) =>
    http<{ news: NewsItem[] }>(`/api/news?symbols=${encodeURIComponent(symbols.join(","))}`),
  triggerRun: (input: TriggerRunInput = {}) =>
    http<RecommendationRun>("/api/runs", { method: "POST", body: JSON.stringify(input) }),
  sendFeedback: (input: FeedbackInput) =>
    http<Feedback>("/api/feedback", { method: "POST", body: JSON.stringify(input) }),
  getCandles: (symbols: string[], range: CandleRange) =>
    http<CandlesResponse>(
      `/api/candles?symbols=${encodeURIComponent(symbols.join(","))}&range=${range}`,
    ),

  // Preference pool
  getPool: () => http<Pool>("/api/pool"),
  updatePool: (input: PoolUpdateInput) =>
    http<Pool>("/api/pool", { method: "PUT", body: JSON.stringify(input) }),
  discoverPool: () => http<Pool>("/api/pool/discover", { method: "POST" }),
  patchDiscovered: (input: DiscoveredPatch) =>
    http<Pool>("/api/pool/discovered", { method: "PATCH", body: JSON.stringify(input) }),
};
