import {
  type CandleRange,
  type CandlesResponse,
  type DiscoveredPatch,
  type Feedback,
  type FeedbackInput,
  type HealthResponse,
  type ListRunsResponse,
  type NewsResponse,
  newsResponseSchema,
  type PoolResponse,
  type PoolUpdateInput,
  type QuotesResponse,
  quotesResponseSchema,
  type RecommendationRun,
  type TriggerRunInput,
} from "@gtas/shared";

const BASE = import.meta.env.VITE_API_BASE_URL ?? "";

/** Minimal structural shape of a Zod schema's `.parse` — avoids a direct zod dep. */
interface Parser<T> {
  parse: (data: unknown) => T;
}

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

/**
 * GET + runtime-validate the response against a shared schema. Honors the
 * project convention of validating external input at the boundary, so a drifted
 * or malformed live payload (e.g. a non-URL news `url`) is caught here rather
 * than rendering as a broken link or `NaNm ago` downstream.
 */
async function httpParsed<T>(path: string, schema: Parser<T>): Promise<T> {
  return schema.parse(await http<unknown>(path));
}

/** Typed client over the backend API. Shapes come from @gtas/shared (single source of truth). */
export const api = {
  health: () => http<HealthResponse>("/api/health"),
  // Pass an explicit limit instead of relying on the backend default — the
  // dashboard scans for the latest run with recommendations, so it needs a
  // window deep enough to look past any recent empty/failed runs.
  listRuns: (limit = 20) => http<ListRunsResponse>(`/api/runs?limit=${limit}`),
  getQuotes: (symbols: string[]) =>
    httpParsed<QuotesResponse>(
      `/api/quotes?symbols=${encodeURIComponent(symbols.join(","))}`,
      quotesResponseSchema,
    ),
  getNews: (symbols: string[]) =>
    httpParsed<NewsResponse>(
      `/api/news?symbols=${encodeURIComponent(symbols.join(","))}`,
      newsResponseSchema,
    ),
  triggerRun: (input: TriggerRunInput = {}) =>
    http<RecommendationRun>("/api/runs", { method: "POST", body: JSON.stringify(input) }),
  sendFeedback: (input: FeedbackInput) =>
    http<Feedback>("/api/feedback", { method: "POST", body: JSON.stringify(input) }),
  getCandles: (symbols: string[], range: CandleRange) =>
    http<CandlesResponse>(
      `/api/candles?symbols=${encodeURIComponent(symbols.join(","))}&range=${range}`,
    ),

  // Preference pool. Every response carries `persisted` — false means the
  // database was unreachable and the pool lives only in server memory.
  getPool: () => http<PoolResponse>("/api/pool"),
  updatePool: (input: PoolUpdateInput) =>
    http<PoolResponse>("/api/pool", { method: "PUT", body: JSON.stringify(input) }),
  discoverPool: () => http<PoolResponse>("/api/pool/discover", { method: "POST" }),
  patchDiscovered: (input: DiscoveredPatch) =>
    http<PoolResponse>("/api/pool/discovered", { method: "PATCH", body: JSON.stringify(input) }),
};
