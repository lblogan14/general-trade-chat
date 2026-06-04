import type {
  Feedback,
  FeedbackInput,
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
  health: () =>
    http<{ status: string; agentMode: "stub" | "live"; version: string }>("/api/health"),
  listRuns: () => http<ListRunsResponse>("/api/runs"),
  getRun: (id: string) => http<RecommendationRun>(`/api/runs/${id}`),
  triggerRun: (input: TriggerRunInput) =>
    http<RecommendationRun>("/api/runs", { method: "POST", body: JSON.stringify(input) }),
  sendFeedback: (input: FeedbackInput) =>
    http<Feedback>("/api/feedback", { method: "POST", body: JSON.stringify(input) }),
};
