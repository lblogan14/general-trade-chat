import { SEMANTIC } from "../../lib/palette";

export interface ScatterPoint {
  /** Stable unique key (e.g. the prediction id) — values can collide. */
  id: string;
  predicted: number;
  actual: number;
  correct: boolean;
  label: string;
}

interface Props {
  points: ScatterPoint[];
  domain?: number;
  size?: number;
}

/**
 * Predicted-vs-actual return scatter with a y=x reference line. Hit/miss is
 * double-encoded: blue (up/correct) vs orange (down/miss) plus position.
 */
export function Scatter({ points, domain = 0.1, size = 220 }: Props) {
  const pad = 24;
  const inner = size - pad * 2;
  const toX = (v: number) => pad + ((v + domain) / (2 * domain)) * inner;
  const toY = (v: number) => pad + (1 - (v + domain) / (2 * domain)) * inner;

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full" style={{ maxWidth: size }}>
      <title>Predicted vs actual return</title>
      {/* axes through zero */}
      <line
        x1={pad}
        y1={toY(0)}
        x2={size - pad}
        y2={toY(0)}
        stroke={SEMANTIC.edge}
        strokeWidth={1}
      />
      <line
        x1={toX(0)}
        y1={pad}
        x2={toX(0)}
        y2={size - pad}
        stroke={SEMANTIC.edge}
        strokeWidth={1}
      />
      {/* y = x reference */}
      <line
        x1={toX(-domain)}
        y1={toY(-domain)}
        x2={toX(domain)}
        y2={toY(domain)}
        stroke={SEMANTIC.fgSubtle}
        strokeWidth={1}
        strokeDasharray="4 4"
      />
      {points.map((p) => (
        <circle
          key={p.id}
          cx={toX(p.predicted)}
          cy={toY(p.actual)}
          r={5}
          fill={p.correct ? SEMANTIC.up : SEMANTIC.down}
          fillOpacity={0.85}
          stroke="#0b0f19"
          strokeWidth={1.5}
        >
          <title>{`${p.label}: predicted ${(p.predicted * 100).toFixed(1)}%, actual ${(p.actual * 100).toFixed(1)}%`}</title>
        </circle>
      ))}
    </svg>
  );
}
