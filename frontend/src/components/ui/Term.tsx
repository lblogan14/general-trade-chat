import type { ReactNode } from "react";
import { getTerm } from "../../lib/glossary";
import { Popover } from "./Popover";

/**
 * Inline jargon term. Renders a dotted-underline trigger; clicking opens a
 * plain-language definition + analogy + "Learn more" link (tiered progressive
 * disclosure). Uses a popover (role=dialog) because it contains a link — per the
 * W3C guidance that interactive help can't live in a pure tooltip.
 *
 *   <Term id="pnl">P&L</Term>
 *
 * If the term isn't in the glossary yet, it renders the text plainly.
 */
export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const entry = getTerm(id);
  const text = children ?? entry?.term ?? id;
  if (!entry) return <>{text}</>;

  return (
    <Popover
      label={`What does ${entry.term} mean?`}
      triggerClassName="cursor-help underline decoration-dotted decoration-fg-subtle underline-offset-2 transition hover:decoration-brand"
      trigger={<span>{text}</span>}
    >
      {(close) => (
        <>
          <p className="font-semibold text-fg">{entry.term}</p>
          <p className="mt-1 text-fg-muted">{entry.short}</p>
          <p className="mt-2 text-xs text-fg-muted">
            <span aria-hidden>💡 </span>
            {entry.analogy}
          </p>
          <p className="mt-1.5 text-xs text-fg-subtle">Why it matters: {entry.why}</p>
          <button
            type="button"
            onClick={() => {
              // Tell the Learn page which entry to scroll to + highlight, then go.
              try {
                sessionStorage.setItem("gtas_learn_term", entry.id);
              } catch {
                // ignore (private mode)
              }
              close();
              window.location.hash = "learn";
              // Already on #learn → no hashchange, Learn stays mounted and its
              // mount-time storage read never runs. Nudge it directly.
              window.dispatchEvent(new CustomEvent("gtas:learn-term", { detail: entry.id }));
            }}
            className="mt-2 inline-block text-xs font-semibold text-info hover:underline"
          >
            Learn more →
          </button>
        </>
      )}
    </Popover>
  );
}
