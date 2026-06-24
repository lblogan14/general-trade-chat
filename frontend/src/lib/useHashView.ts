import { useCallback, useEffect, useState } from "react";
import { NAV, type ViewId } from "../components/layout/Sidebar";

const IDS = NAV.map((n) => n.id) as string[];

function parseHash(): ViewId {
  const h = window.location.hash.replace(/^#\/?/, "");
  return IDS.includes(h) ? (h as ViewId) : "today";
}

/**
 * Hash-based routing for the dashboard views. Each tab gets its own URL
 * (`#agents`, `#predictions`, …) so views are shareable/bookmarkable and the
 * browser back/forward buttons work — without pulling in a router or needing
 * server-side history fallback. Returns `[view, navigate]`.
 */
export function useHashView(): [ViewId, (v: ViewId) => void] {
  const [view, setView] = useState<ViewId>(parseHash);

  useEffect(() => {
    const onHashChange = () => setView(parseHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Stable identity so consumers can safely list it in effect dependencies.
  const navigate = useCallback((v: ViewId) => {
    if (window.location.hash.replace(/^#\/?/, "") === v) setView(v);
    else window.location.hash = v; // fires hashchange → setView
  }, []);

  return [view, navigate];
}
