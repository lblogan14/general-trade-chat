import type { ReactNode } from "react";
import { Popover } from "./Popover";

interface PanelProps {
  title?: string;
  subtitle?: string;
  icon?: string;
  action?: ReactNode;
  /** Plain-language "what is this section & how does it help me" text. */
  help?: ReactNode;
  id?: string;
  className?: string;
  children: ReactNode;
}

/** A bento tile. Surface card with an optional header row + "?" help popover. */
export function Panel({
  title,
  subtitle,
  icon,
  action,
  help,
  id,
  className = "",
  children,
}: PanelProps) {
  return (
    <section
      id={id}
      className={`scroll-mt-20 rounded-2xl border border-edge/70 bg-surface/80 p-4 shadow-lg shadow-black/20 backdrop-blur-sm ${className}`}
    >
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-fg">
                {icon && <span aria-hidden>{icon}</span>}
                {title}
              </h2>
              {help && (
                <Popover
                  label={`What is ${title}?`}
                  triggerClassName="grid h-4 w-4 place-items-center rounded-full border border-edge text-[10px] font-bold text-fg-subtle transition hover:border-brand hover:text-brand"
                  trigger="?"
                >
                  <p className="mb-1 font-semibold text-fg">{title}</p>
                  <div className="text-fg-muted">{help}</div>
                </Popover>
              )}
            </div>
            {subtitle && <p className="mt-0.5 text-xs text-fg-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
