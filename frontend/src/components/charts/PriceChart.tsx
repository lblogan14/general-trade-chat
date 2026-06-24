import { useId } from "react";
import { SEMANTIC } from "../../lib/palette";

interface Props {
  /** Close prices, oldest → newest. */
  values: number[];
  height?: number;
}

/** Single-series price line with a gradient fill and faint gridlines. */
export function PriceChart({ values, height = 140 }: Props) {
  // Unique per instance — many charts render on one page and SVG gradient ids
  // are document-global.
  const id = useId();
  if (values.length < 2) return null;
  const w = 600;
  const h = height;
  const padY = 10;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => padY + (1 - (v - min) / range) * (h - padY * 2);

  const up = (values.at(-1) ?? 0) >= (values[0] ?? 0);
  const color = up ? SEMANTIC.gain : SEMANTIC.loss;

  const line = `M${values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" L")}`;
  const area = `${line} L${w},${h} L0,${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
      <title>Price over time</title>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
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
