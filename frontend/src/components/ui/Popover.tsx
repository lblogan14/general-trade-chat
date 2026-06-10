import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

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

const PANEL_WIDTH = 288; // w-72
const MARGIN = 8;

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';

/**
 * Accessible popover: the panel is portaled to <body> (so it never nests a block
 * dialog inside phrasing content) and positioned next to the trigger. On open,
 * focus moves into the panel; Tab is trapped within it; Escape or outside-click
 * closes and restores focus to the trigger. Used for inline term definitions,
 * section "?" help, and the top-bar help menu.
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
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const place = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const maxLeft = window.innerWidth - PANEL_WIDTH - MARGIN;
    const left = align === "right" ? r.right - PANEL_WIDTH : r.left;
    setPos({ top: r.bottom + MARGIN, left: Math.max(MARGIN, Math.min(left, maxLeft)) });
  }, [align]);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    // Move focus into the panel (first focusable child, else the panel itself).
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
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
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false); // outside click: let focus go where the user clicked
    };
    const reposition = () => place();

    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, place, close]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            style={{ position: "fixed", top: pos.top, left: pos.left, width: PANEL_WIDTH }}
            className={`z-50 max-w-[calc(100vw-1rem)] rounded-xl border border-edge bg-raised p-3 text-left text-sm font-normal text-fg shadow-2xl shadow-black/50 focus:outline-none ${panelClassName}`}
          >
            {typeof children === "function" ? children(close) : children}
          </div>,
          document.body,
        )}
    </>
  );
}
