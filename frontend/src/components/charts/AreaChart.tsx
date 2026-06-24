import { useId } from "react";
import { SEMANTIC } from "../../lib/palette";

export interface AreaPoint {
  label: string;
  value: number;
  benchmark?: number;
}

interface Props {
  points: AreaPoint[];
  height?: number;
}

/** P&L / equity area chart with a dashed benchmark line. */
export function AreaChart({ points, height = 220 }: Props) {
  // Unique per instance — SVG gradient ids are document-global.
  const id = useId();
  if (points.length < 2) return null;
  const w = 600;
  const h = height;
  const padY = 12;

  const values = points.map((p) => p.value);
  const benches = points.map((p) => p.benchmark ?? p.value);
  const min = Math.min(...values, ...benches);
  const max = Math.max(...values, ...benches);
  const range = max - min || 1;

  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (v: number) => padY + (1 - (v - min) / range) * (h - padY * 2);

  const up = (points.at(-1)?.value ?? 0) >= (points[0]?.value ?? 0);
  const color = up ? SEMANTIC.gain : SEMANTIC.loss;

  const line = `M${points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" L")}`;
  const area = `${line} L${w},${h} L0,${h} Z`;
  // Only draw the benchmark when at least one point actually carries one —
  // otherwise it would render a redundant dashed line glued on top of equity.
  const hasBenchmark = points.some((p) => p.benchmark !== undefined);
  const benchLine = hasBenchmark
    ? `M${points.map((p, i) => `${x(i).toFixed(1)},${y(p.benchmark ?? p.value).toFixed(1)}`).join(" L")}`
    : null;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
      <title>Equity over time</title>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => (
        <line
          key={g}
          x1={0}
          x2={w}
          y1={padY + g * (h - padY * 2)}
          y2={padY + g * (h - padY * 2)}
          stroke={SEMANTIC.edge}
          strokeWidth={1}
          strokeDasharray="2 4"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path d={area} fill={`url(#${id})`} />
      {benchLine && (
        <path
          d={benchLine}
          fill="none"
          stroke={SEMANTIC.fgSubtle}
          strokeWidth={1.25}
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
