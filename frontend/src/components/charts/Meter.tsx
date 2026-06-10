interface Props {
  /** 0..1 */
  value: number;
  color?: string;
  /** Optional label rendered above the track on the right. */
  trailing?: string;
  height?: number;
}

/** Horizontal progress meter — used for confidence and allowance usage. */
export function Meter({ value, color = "#6366f1", trailing, height = 8 }: Props) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div>
      {trailing && (
        <div className="mb-1 flex justify-end text-xs text-fg-muted">
          <span>{trailing}</span>
        </div>
      )}
      <div className="w-full overflow-hidden rounded-full bg-raised" style={{ height }}>
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
