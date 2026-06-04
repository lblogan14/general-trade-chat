import type { AgentKind, SentimentLabel } from "@gtas/shared";

/**
 * Categorical data-viz palette (max contrast between neighbors, blue/orange
 * CVD-safe core). Use in sequence; cap a chart at ~6-7 series.
 */
export const CATEGORICAL = [
  "#6366f1", // indigo
  "#38bdf8", // sky
  "#34d399", // emerald
  "#fbbf24", // amber
  "#f472b6", // pink
  "#a78bfa", // violet
  "#22d3ee", // cyan
  "#fb923c", // orange
] as const;

/** Stable color per agent for charts/legends. */
export const AGENT_COLORS: Record<AgentKind, string> = {
  technical: "#38bdf8",
  social: "#f472b6",
  search: "#a78bfa",
};

export const AGENT_LABELS: Record<AgentKind, string> = {
  technical: "Technical",
  social: "Social",
  search: "Search",
};

/** Raw hex for gain/loss/flat (for SVG fills where Tailwind classes don't reach). */
export const SEMANTIC = {
  gain: "#22c55e",
  loss: "#f43f5e",
  flat: "#94a3b8",
  up: "#3b82f6",
  down: "#f59e0b",
  brand: "#6366f1",
  info: "#38bdf8",
  edge: "#2a3350",
  fgSubtle: "#6b7490",
} as const;

export const SENTIMENT_HEX: Record<SentimentLabel, string> = {
  bullish: "#22c55e",
  neutral: "#94a3b8",
  bearish: "#f43f5e",
};

export const SENTIMENT_BADGE: Record<SentimentLabel, string> = {
  bullish: "bg-gain/15 text-gain ring-1 ring-gain/30",
  neutral: "bg-flat/15 text-flat ring-1 ring-flat/30",
  bearish: "bg-loss/15 text-loss ring-1 ring-loss/30",
};

/** Confidence ramp (low→high) — read by lightness too, paired with a % label. */
export function confidenceColor(confidence: number): string {
  if (confidence >= 0.75) return "#34d399";
  if (confidence >= 0.5) return "#22d3ee";
  if (confidence >= 0.25) return "#3b82f6";
  return "#475569";
}
