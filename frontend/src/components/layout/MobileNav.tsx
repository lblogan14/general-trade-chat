import { useEffect } from "react";
import { NAV, type ViewId } from "./Sidebar";

interface Props {
  open: boolean;
  active: ViewId;
  onSelect: (id: ViewId) => void;
  onClose: () => void;
}

/** Slide-over navigation for viewports below `lg` (where the sidebar is hidden). */
export function MobileNav({ open, active, onSelect, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Navigation"
    >
      <button
        type="button"
        aria-label="Close navigation"
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
      />
      <nav className="absolute left-0 top-0 flex h-full w-64 flex-col border-r border-edge bg-surface p-4">
        <div className="mb-6 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand2 text-lg font-bold text-white">
              S
            </span>
            <span className="text-sm font-semibold text-fg">Swarm Desk</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-lg px-2 py-1 text-fg-muted hover:bg-raised hover:text-fg"
          >
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-1">
          {NAV.map((item) => {
            const isActive = item.id === active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition ${
                  isActive
                    ? "bg-brand/15 font-semibold text-fg ring-1 ring-brand/40"
                    : "text-fg-muted hover:bg-raised hover:text-fg"
                }`}
              >
                <span aria-hidden className="text-base">
                  {item.icon}
                </span>
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
