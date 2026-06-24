import { useCallback, useEffect, useMemo, useState } from "react";
import { CATEGORY_ORDER, type GlossaryCategory, glossaryList } from "../../lib/glossary";
import { Panel } from "../ui/Panel";

/**
 * The Learn hub: a searchable, beginner-first glossary grouped by topic. This is
 * the "full lesson" tier of the progressive-disclosure ladder — inline term
 * popovers and section "?" icons link here via "Learn more".
 */
export function Learn() {
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const all = glossaryList();

  const focusTerm = useCallback((target: string) => {
    setHighlighted(target);
    requestAnimationFrame(() => {
      document
        .getElementById(`term-${target}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, []);

  // Deep-link from a term's "Learn more →": scroll to and highlight the entry.
  // Two paths: sessionStorage on mount (navigated here from another view), and
  // a custom event (already on this view — no hashchange/remount happens).
  useEffect(() => {
    let target: string | null = null;
    try {
      target = sessionStorage.getItem("gtas_learn_term");
      if (target) sessionStorage.removeItem("gtas_learn_term");
    } catch {
      // ignore
    }
    if (target) focusTerm(target);

    const onTerm = (e: Event) => {
      try {
        sessionStorage.removeItem("gtas_learn_term");
      } catch {
        // ignore
      }
      const id = (e as CustomEvent<string>).detail;
      if (id) focusTerm(id);
    };
    window.addEventListener("gtas:learn-term", onTerm);
    return () => window.removeEventListener("gtas:learn-term", onTerm);
  }, [focusTerm]);

  // Fade the highlight out after a moment.
  useEffect(() => {
    if (!highlighted) return;
    const t = setTimeout(() => setHighlighted(null), 2500);
    return () => clearTimeout(t);
  }, [highlighted]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q
      ? all.filter(
          (e) =>
            e.term.toLowerCase().includes(q) ||
            e.short.toLowerCase().includes(q) ||
            e.category.toLowerCase().includes(q),
        )
      : all;
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: matches.filter((e) => e.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [query, all]);

  const count = grouped.reduce((n, g) => n + g.items.length, 0);

  return (
    <Panel
      id="learn"
      title="Learn"
      icon="📚"
      subtitle="Every term on this dashboard, in plain English — no experience needed"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search terms… (e.g. alpha, RSI, short)"
          className="w-full max-w-sm rounded-lg border border-edge bg-canvas/60 px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:border-brand/60 focus:outline-none"
        />
        <span className="text-xs text-fg-subtle">{count} terms</span>
      </div>

      {grouped.length === 0 && (
        <p className="text-sm text-fg-muted">No terms match “{query}”. Try another word.</p>
      )}

      <div className="space-y-6">
        {grouped.map((group) => (
          <CategoryBlock
            key={group.category}
            category={group.category}
            items={group.items}
            highlighted={highlighted}
          />
        ))}
      </div>

      <p className="mt-6 rounded-lg border border-edge/50 bg-canvas/40 px-3 py-2 text-xs text-fg-subtle">
        New to investing? A friendly order to learn in: <strong>Positions</strong> →{" "}
        <strong>Profit & Loss</strong> → <strong>Risk & Allocation</strong> →{" "}
        <strong>Performance & Benchmarks</strong> → everything else. Take your time — and remember
        this app uses pretend money so you can practice safely.
      </p>
    </Panel>
  );
}

function CategoryBlock({
  category,
  items,
  highlighted,
}: {
  category: GlossaryCategory;
  items: ReturnType<typeof glossaryList>;
  highlighted: string | null;
}) {
  return (
    <section>
      <h3 className="mb-2 border-b border-edge/50 pb-1 text-sm font-semibold text-brand2">
        {category}
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((e) => (
          <article
            id={`term-${e.id}`}
            key={e.id}
            className={`rounded-xl border bg-canvas/40 p-3 transition ${
              highlighted === e.id ? "border-brand ring-2 ring-brand/60" : "border-edge/60"
            }`}
          >
            <h4 className="font-semibold text-fg">{e.term}</h4>
            <p className="mt-1 text-sm text-fg-muted">{e.short}</p>
            <p className="mt-2 text-xs text-fg-muted">
              <span aria-hidden>💡 </span>
              {e.analogy}
            </p>
            <p className="mt-1.5 text-xs text-fg-subtle">
              <span className="font-medium">Why it matters:</span> {e.why}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
