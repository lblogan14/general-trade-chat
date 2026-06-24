import type { Action, Recommendation } from "@gtas/shared";

/** Badge classes for each action — gain-tinted for bullish, loss for bearish. */
const ACTION_STYLES: Record<Action, string> = {
  buy: "bg-gain/15 text-gain ring-1 ring-gain/30",
  accumulate: "bg-gain/10 text-gain ring-1 ring-gain/20",
  hold: "bg-flat/15 text-flat ring-1 ring-flat/30",
  reduce: "bg-down/15 text-down ring-1 ring-down/30",
  sell: "bg-loss/15 text-loss ring-1 ring-loss/30",
};

export function actionStyle(action: Action): string {
  return ACTION_STYLES[action];
}

/** Conviction (0..1) → integer percent. */
export function convictionPercent(conviction: number): number {
  return Math.round(Math.max(0, Math.min(1, conviction)) * 100);
}

const AGREEMENT_LABELS: Record<Recommendation["agentAgreement"], string> = {
  unanimous: "Unanimous",
  majority: "Majority",
  split: "Split",
  contested: "Contested",
};

export function agreementLabel(agreement: Recommendation["agentAgreement"]): string {
  return AGREEMENT_LABELS[agreement];
}

const currencyFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatCurrency(value: number): string {
  return currencyFmt.format(value);
}

/** Signed currency, e.g. "+$1,240" / "-$320". */
export function formatSignedCurrency(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${formatCurrency(Math.abs(value))}`;
}

/** `value` is a fraction (0.034) → "+3.4%". */
export function formatSignedPct(value: number, digits = 1): string {
  // Snap values that round to zero at this precision to exactly 0, so a tiny
  // negative doesn't render as "-0.0%".
  const factor = 10 ** digits;
  const pct = Math.round(value * 100 * factor) / factor;
  const v = pct === 0 ? 0 : pct;
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(digits)}%`;
}

export function formatPct(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export type Trend = "up" | "down" | "flat";

export function trendOf(value: number): Trend {
  if (value > 0) return "up";
  if (value < 0) return "down";
  return "flat";
}

/** Tailwind text-color class for a gain/loss value (paired with an arrow elsewhere). */
export function trendTextClass(value: number): string {
  const t = trendOf(value);
  return t === "up" ? "text-gain" : t === "down" ? "text-loss" : "text-flat";
}

/** Arrow glyph that double-encodes direction for colorblind safety. */
export function trendArrow(value: number): string {
  const t = trendOf(value);
  return t === "up" ? "▲" : t === "down" ? "▼" : "▬";
}

export function relativeTime(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "recently"; // guard against a malformed timestamp
  const diffMs = now - t;
  const mins = Math.round(Math.abs(diffMs) / 60000);
  const suffix = diffMs >= 0 ? "ago" : "from now";
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ${suffix}`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ${suffix}`;
  const days = Math.round(hours / 24);
  return `${days}d ${suffix}`;
}
