import type {
  Feedback,
  FeedbackInput,
  HealthResponse,
  ListRunsResponse,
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
  triggerRun: (input: TriggerRunInput) =>
    http<RecommendationRun>("/api/runs", { method: "POST", body: JSON.stringify(input) }),
  sendFeedback: (input: FeedbackInput) =>
    http<Feedback>("/api/feedback", { method: "POST", body: JSON.stringify(input) }),
};
