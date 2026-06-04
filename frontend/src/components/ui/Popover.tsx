import { type ReactNode, useEffect, useId, useRef, useState } from "react";

interface Props {
  /** The clickable trigger (rendered inside a button). */
  trigger: ReactNode;
  /** Popover content. Pass a function to receive a `close()` callback (menus). */
  children: ReactNode | ((close: () => void) => ReactNode);
  /** Accessible label for the trigger button. */
  label: string;
  triggerClassName?: string;
  /** Horizontal alignment of the panel relative to the trigger. */
  align?: "left" | "right";
  panelClassName?: string;
}

/**
 * Lightweight accessible popover: toggles on click, closes on Escape or
 * outside-click, and is keyboard-operable. Used for the inline term definitions,
 * the per-section "?" help, and the top-bar help menu — no dependency needed.
 */
export function Popover({
  trigger,
  children,
  label,
  triggerClassName = "",
  align = "left",
  panelClassName = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <span ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          className={`absolute top-full z-30 mt-2 w-72 rounded-xl border border-edge bg-raised p-3 text-left text-sm font-normal text-fg shadow-2xl shadow-black/50 ${
            align === "right" ? "right-0" : "left-0"
          } ${panelClassName}`}
        >
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>
      )}
    </span>
  );
}
