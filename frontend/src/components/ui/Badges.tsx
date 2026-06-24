import type { Direction } from "@gtas/shared";
import type { ReactNode } from "react";
import {
  formatSignedCurrency,
  formatSignedPct,
  trendArrow,
  trendTextClass,
} from "../../lib/format";

/** Generic pill/badge. */
export function Pill({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * A gain/loss delta, double-encoded with an arrow + sign (never color alone).
 * Pass a fraction for `pct`, or an absolute number for `currency`.
 */
export function DeltaBadge({
  value,
  pct,
  currency,
}: {
  value: number;
  pct?: boolean;
  currency?: boolean;
}) {
  const text = pct ? formatSignedPct(value) : currency ? formatSignedCurrency(value) : `${value}`;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-sm font-semibold ${trendTextClass(value)}`}
    >
      <span aria-hidden className="text-[0.7em]">
        {trendArrow(value)}
      </span>
      {text}
    </span>
  );
}

const DIRECTION_META: Record<Direction, { arrow: string; label: string; cls: string }> = {
  long: { arrow: "▲", label: "Long", cls: "text-gain" },
  short: { arrow: "▼", label: "Short", cls: "text-loss" },
  neutral: { arrow: "▬", label: "Neutral", cls: "text-flat" },
};

/** Directional stance, double-encoded with an arrow + label (not color alone). */
export function DirectionTag({ direction }: { direction: Direction }) {
  const m = DIRECTION_META[direction];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${m.cls}`}>
      <span aria-hidden>{m.arrow}</span>
      {m.label}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  open: "bg-info/15 text-info ring-1 ring-info/30",
  closed: "bg-flat/15 text-flat ring-1 ring-flat/30",
  skipped: "bg-edge/60 text-fg-subtle ring-1 ring-edge",
  correct: "bg-gain/15 text-gain ring-1 ring-gain/30",
  incorrect: "bg-loss/15 text-loss ring-1 ring-loss/30",
  pending: "bg-warn/15 text-warn ring-1 ring-warn/30",
  partial: "bg-brand/15 text-brand2 ring-1 ring-brand/30",
};

export function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] ?? "bg-edge/60 text-fg-muted";
  const glyph =
    status === "correct" ? "✓" : status === "incorrect" ? "✕" : status === "pending" ? "◷" : "";
  return (
    <Pill className={cls}>
      {glyph && <span aria-hidden>{glyph}</span>}
      <span className="capitalize">{status}</span>
    </Pill>
  );
}
