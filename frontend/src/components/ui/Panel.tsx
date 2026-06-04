import type { ReactNode } from "react";

interface PanelProps {
  title?: string;
  subtitle?: string;
  icon?: string;
  action?: ReactNode;
  id?: string;
  className?: string;
  children: ReactNode;
}

/** A bento tile. Surface card with an optional header row. */
export function Panel({ title, subtitle, icon, action, id, className = "", children }: PanelProps) {
  return (
    <section
      id={id}
      className={`scroll-mt-20 rounded-2xl border border-edge/70 bg-surface/80 p-4 shadow-lg shadow-black/20 backdrop-blur-sm ${className}`}
    >
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-2">
          <div>
            {title && (
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-fg">
                {icon && <span aria-hidden>{icon}</span>}
                {title}
              </h2>
            )}
            {subtitle && <p className="mt-0.5 text-xs text-fg-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
