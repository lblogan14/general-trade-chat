export type ViewId =
  | "today"
  | "watchlist"
  | "market"
  | "agents"
  | "performance"
  | "predictions"
  | "analysis"
  | "journal"
  | "decisions"
  | "news"
  | "learn";

export const NAV: { id: ViewId; label: string; icon: string }[] = [
  { id: "today", label: "Today", icon: "🎯" },
  { id: "watchlist", label: "Watchlist", icon: "📋" },
  { id: "market", label: "Market Data", icon: "📊" },
  { id: "agents", label: "Agents", icon: "🧠" },
  { id: "performance", label: "Performance", icon: "📈" },
  { id: "predictions", label: "Predictions", icon: "🎲" },
  { id: "analysis", label: "Analysis", icon: "🔬" },
  { id: "journal", label: "Swarm Journal", icon: "📓" },
  { id: "decisions", label: "My Decisions", icon: "🧾" },
  { id: "news", label: "News", icon: "📰" },
  { id: "learn", label: "Learn", icon: "📚" },
];

interface Props {
  active: ViewId;
  onSelect: (id: ViewId) => void;
}

export function Sidebar({ active, onSelect }: Props) {
  return (
    <aside className="sticky top-0 hidden h-screen w-52 shrink-0 flex-col border-r border-edge/60 bg-surface/60 px-3 py-4 backdrop-blur-sm lg:flex">
      <div className="mb-6 flex items-center gap-2 px-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand2 text-lg font-bold text-white">
          S
        </span>
        <span className="text-sm font-semibold text-fg">Swarm Desk</span>
      </div>
      <nav className="flex flex-col gap-1">
        {NAV.map((item) => {
          const isActive = item.id === active;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              title={item.label}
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
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
