import { useEffect, useRef, useState } from "react";
import type { ViewId } from "./layout/Sidebar";

const FOCUSABLE = 'a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])';

interface Step {
  view: ViewId;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    view: "today",
    title: "👋 Welcome to your trading desk",
    body: "A team of AI analysts studies the market and boils it down to one clear suggestion per stock. Everything here uses pretend money, so you can explore with zero risk.",
  },
  {
    view: "today",
    title: "🎯 Today's recommendation",
    body: "The big card shows the call (Buy / Hold / Sell) and how confident the AI is. See a word with a dotted underline, or a “?” on a section? Tap it for a plain-English explanation.",
  },
  {
    view: "performance",
    title: "📈 How you're doing",
    body: "This tracks how your pretend money would have grown versus simply buying the whole market (the dashed line). Staying above it means you're “beating the market.”",
  },
  {
    view: "decisions",
    title: "🧾 Your decisions",
    body: "Log what you'd actually do — follow, watch, or dismiss — with an optional note. Over time the app learns your style from this history.",
  },
  {
    view: "learn",
    title: "📚 Never get stuck on jargon",
    body: "The Learn page explains every term with a simple analogy. That's it — you're ready. Remember: practice money, real lessons. Have fun!",
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: ViewId) => void;
}

/**
 * Opt-in, ≤5-step orientation tour. Each step switches the dashboard to the
 * relevant view and explains it in plain language. Always dismissible; shows
 * progress. (Research: linear forced tours get skipped — this one is short and
 * skippable, and re-launchable from the Help menu.)
 */
export function Tour({ open, onClose, onNavigate }: Props) {
  const [step, setStep] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  // Reset to the first step (and its view) each time the tour opens. Step
  // navigation happens in the button handlers, not an effect — re-renders of
  // the parent must never snap the view back while the user explores.
  useEffect(() => {
    if (open) {
      setStep(0);
      onNavigate(STEPS[0]?.view ?? "today");
    }
  }, [open, onNavigate]);

  function goToStep(next: number) {
    setStep(next);
    onNavigate(STEPS[next]?.view ?? "today");
  }

  // Modal focus management: remember focus, trap Tab, Escape to close, restore.
  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement;
    const card = cardRef.current;
    // Focus the primary action (the last focusable: Next / Got it).
    const items = card ? Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];
    (items.at(-1) ?? card)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !card) return;
      const items = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const firstItem = items[0] as HTMLElement;
      const lastItem = items[items.length - 1] as HTMLElement;
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      restoreFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  const current = STEPS[step];
  if (!current) return null;
  const isLast = step === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Guided tour"
    >
      <div
        ref={cardRef}
        className="mb-2 w-full max-w-lg rounded-2xl border border-brand/40 bg-raised p-5 shadow-2xl shadow-black/60"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold text-fg">{current.title}</h2>
          <button type="button" onClick={onClose} className="text-xs text-fg-subtle hover:text-fg">
            Skip ✕
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-fg-muted">{current.body}</p>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? "w-5 bg-brand" : "w-1.5 bg-edge"
                }`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => goToStep(step - 1)}
                className="rounded-lg px-3 py-1.5 text-sm text-fg-muted hover:bg-canvas/60"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? onClose() : goToStep(step + 1))}
              className="rounded-lg bg-gradient-to-br from-brand to-brand2 px-4 py-1.5 text-sm font-semibold text-white"
            >
              {isLast ? "Got it" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
