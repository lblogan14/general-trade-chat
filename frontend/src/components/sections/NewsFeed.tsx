import type { NewsItem } from "@gtas/shared";
import { useState } from "react";
import { relativeTime } from "../../lib/format";
import { sectionHelp } from "../../lib/help";
import { AGENT_LABELS, SENTIMENT_BADGE } from "../../lib/palette";
import { Pill } from "../ui/Badges";
import { Panel } from "../ui/Panel";

type Filter = "all" | "news" | "social";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return "link";
  }
}

export function NewsFeed({ news, now = Date.now() }: { news: NewsItem[]; now?: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const items = news.filter((n) => filter === "all" || n.kind === filter);

  return (
    <Panel
      id="news"
      title="News & Social"
      icon="📰"
      subtitle="Sources behind today's analysis — verify every claim"
      help={sectionHelp.news}
      className="lg:row-span-2"
      action={
        <div className="flex gap-1 rounded-lg bg-raised/60 p-0.5">
          {(["all", "news", "social"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-md px-2 py-0.5 text-xs font-semibold capitalize transition ${
                f === filter ? "bg-brand text-white" : "text-fg-muted hover:text-fg"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      }
    >
      {items.length === 0 && (
        <p className="py-6 text-center text-sm text-fg-subtle">
          {news.length === 0
            ? "No news or social items collected yet — run the swarm to gather sources."
            : `No ${filter} items in this batch — try another filter.`}
        </p>
      )}
      <ul className="space-y-2">
        {items.map((n) => (
          <li
            key={n.id}
            className="rounded-xl border border-edge/60 bg-canvas/40 p-3 transition hover:border-brand/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                <span aria-hidden>{n.kind === "social" ? "💬" : "📄"}</span>
                <span className="font-medium text-fg">{n.source}</span>
                <span aria-hidden>·</span>
                <span>{relativeTime(n.publishedAt, now)}</span>
              </span>
              <Pill className={SENTIMENT_BADGE[n.sentiment]}>
                {n.sentiment === "bullish" ? "▲" : n.sentiment === "bearish" ? "▼" : "▬"}
                {n.sentiment}
              </Pill>
            </div>

            <a
              href={n.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 block text-sm font-medium text-fg hover:text-info"
            >
              {n.title}
            </a>

            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
              {n.symbols.map((s) => (
                <span
                  key={s}
                  className="rounded bg-raised/60 px-1.5 py-0.5 font-mono text-fg-muted"
                >
                  {s}
                </span>
              ))}
              <span className="ml-auto flex items-center gap-1">
                via {AGENT_LABELS[n.surfacedBy]} ·
                <span className="text-info">{hostOf(n.url)} ↗</span>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
