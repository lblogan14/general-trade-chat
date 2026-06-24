# Frontend audit — Round 2 (React 19 + Vite + Tailwind v4 + TanStack Query)

**Summary.** Round 1 fixed the large batch of critical/high issues and the fixes generally hold up under
scrutiny: the Watchlist adopted-snapshot dirty-tracking is sound (no adopt-loop or wipe-the-draft race),
the `usePool` shared-key wiring is correct, the `manualRun` plumbing and TopBar live/demo badge logic are
correct, the per-symbol notes/feedback keying in `TodayRecommendation` is correct, the Tour and Popover
focus management are solid, and the Term/Learn deep-link works on both the navigate-here and already-here
paths. typecheck and `biome check` are both clean. The remaining issues are lower-severity: one **regression
left undone** from round 1 (the Scatter React key was supposed to be threaded from a prediction `id` but
still composes `label+predicted+actual`, so duplicate-key collisions are still possible), a genuine
**FeedbackButtons UX gap** (a transient mutation success is shown permanently and there is no way to submit
a second rating or re-rate after an error), unvalidated live news/quotes flowing into the UI raw, a couple
of small correctness/coupling smells, and dead code that round 1 did not catch (`Sparkline.fill`,
`AreaChart` benchmark `false`-branch, `trendTextClass` is fine but `SEMANTIC.up/down` usage is thin). None
are crash-level on the happy path.

**Counts by severity:** Critical 0 · High 1 · Medium 6 · Low 7 (14 findings)

---

### FE-R2-01 — High [Bug] FeedbackButtons shows success forever and blocks re-rating / retry-after-error
- **Location:** `frontend/src/components/FeedbackButtons.tsx:18-25,54-56`
- **What:** The component renders a terminal success node the moment `mutation.isSuccess` is true:
  ```tsx
  if (mutation.isSuccess) {
    return <p className="mt-4 text-xs text-gain">Thanks — feedback recorded.</p>;
  }
  ```
  Once a rating posts, the input + both buttons are unmounted permanently for that `key` (the component is
  keyed `${run.id}-${rec.symbol}` in `TodayRecommendation.tsx:239`, so it only resets when the run or symbol
  changes). Two consequences:
  1. **No re-rate / change-of-mind:** a user who clicks 👍 cannot then switch to 👎 (or vice-versa) for the
     same recommendation — the buttons are gone.
  2. **Error has no recovery path that disables the success swap, but the bigger issue is the comment is
     also lost** — the success branch ignores whether a *different* rating could still be useful, and the
     "Optional comment" the user typed is discarded with no confirmation it was sent.
  The error branch (line 54) is now reachable (good — round 1's dead-error-branch bug is fixed), but on
  error the buttons stay enabled, which is correct; the asymmetry is only on success.
- **Impact:** The feedback loop is a stated core feature. A single accidental click locks the
  recommendation's rating for the life of that run/symbol with no visible undo, and there is no affordance to
  submit a corrected rating. For a beginner audience this is a real footgun.
- **Fix:** Replace the early-return with an inline confirmation that *keeps the buttons mounted* (e.g. show
  "Thanks — recorded 👍" above the still-clickable buttons, highlighting the chosen one), or add a "change
  rating" affordance. At minimum, allow a second submission to overwrite the first.

---

### FE-R2-02 — Medium [Bug] Round-1 fix for Scatter key collisions (FE-19) was not applied — duplicate React keys still possible
- **Location:** `frontend/src/components/charts/Scatter.tsx:3-8,56-58`; producer `frontend/src/components/sections/Predictions.tsx:19-24`
- **What:** Round 1 recorded FE-19 as "✅ FIXED … the scatter key is now composite … thread prediction `id`
  into `ScatterPoint`." The composite part landed, but the `id` threading did **not**: `ScatterPoint` still
  has no `id` field, and the key is composed from value fields:
  ```tsx
  key={`${p.label}-${p.predicted}-${p.actual}`}
  ```
  `Predictions.tsx` builds `predicted` as `(±1) * confidence * 0.08` and `actual` as `realizedReturn`. Two
  graded predictions on the **same symbol** with the same rounded confidence/direction and an equal
  `realizedReturn` would collide. With live data (multiple graded calls per symbol across runs) this is
  plausible, not merely theoretical.
- **Impact:** Potential React duplicate-key warnings and reconciliation glitches in the predictions scatter
  — exactly the case the round-1 entry claimed to have closed.
- **Fix:** Add `id: string` to `ScatterPoint`, set it from `p.id` in `Predictions.tsx`, and key the circle by
  `p.id`. (The `<title>` text can stay value-based.)

### FE-R2-03 — Medium [Issue] Live `news` and `quotes` are consumed raw — never validated against the shared schemas in the browser
- **Location:** `frontend/src/lib/useDashboard.ts:40-47`; `frontend/src/lib/api.ts:34-37`
- **What:** `api.getQuotes` / `api.getNews` return `await res.json()` cast to the shared response type with no
  runtime `parse()`. The results flow straight into `generateDashboard(...)` and onto the UI. The backend
  runs outbound payloads through `checked()` in dev, but in production (or against any drifted/old backend)
  the frontend trusts the shape. `newsItemSchema` requires `url: z.string().url()` and
  `publishedAt: z.string().datetime()`; a malformed Finnhub URL would still be rendered as an `<a href>` in
  `TodayRecommendation` source chips (`NewsFeed` guards `hostOf` but the anchor href is unguarded), and a bad
  `publishedAt` would make `relativeTime` emit `NaN`.
- **Impact:** The round-1 contract discipline ("validate all external input with the shared Zod schemas at
  the boundary," per CLAUDE.md) is not honored on the browser side for the two newest live endpoints. Most
  failure modes are cosmetic (`NaNm ago`, a dead link) rather than a crash, but it violates the stated
  convention and the snapshot is never `parse()`d either.
- **Fix:** Parse `quotesResponseSchema` / `newsResponseSchema` in `api.ts` (or in `useDashboard`) before use,
  failing soft to empty on a parse error the same way the `.catch(() => ({ … }))` already does for network
  errors.

### FE-R2-04 — Medium [Issue] `["candles", symbols, range]` query key churns whenever pool object identity changes; range buttons can refetch live data needlessly
- **Location:** `frontend/src/components/sections/MarketData.tsx:37-43`
- **What:** `symbols` is recomputed by `poolSymbols(poolQuery.data)` on every render and used directly in the
  query key. TanStack hashes keys structurally, so a *content-stable* `symbols` array is fine. But the
  candles query has **no `staleTime`** (so it inherits the global 30s) and is keyed on the symbol list +
  range only; each distinct `range` is a separate cache entry that refetches on first visit. More
  importantly, because `MarketData` and `Watchlist` share `["pool"]`, a `setQueryData(["pool"], …)` after a
  Watchlist save changes `poolQuery.data` identity; if the *symbol set* is unchanged the candles key is
  unchanged (good), but if the user approved a discovered symbol the candles refetch is correct yet
  uncached-per-range, so switching ranges re-hits the network each time within a session.
- **Impact:** Extra Alpha Vantage calls (a rate-limited free tier) when toggling ranges; minor. Not a
  correctness bug, but worth a `staleTime` so range toggles within a session are cached.
- **Fix:** Give the candles query a generous `staleTime` (e.g. 5–10 min — daily candles barely change
  intraday) so re-selecting a previously viewed range is served from cache.

### FE-R2-05 — Medium [Issue] Removing a pinned symbol ignores `assetClass`; two pins that differ only by class can't coexist cleanly
- **Location:** `frontend/src/components/sections/Watchlist.tsx:117,196-214,208`
- **What:** Add-symbol dedupes by `pinnedSet` keyed on `parsed.data.symbol` only (line 117), and remove
  filters by `x.symbol !== p.symbol` (line 208). The pinned list is also keyed `key={p.symbol}` (line 198).
  So the symbol is treated as globally unique regardless of `assetClass`. That is internally consistent for
  the add path (you can't add the same symbol twice), but the data model (`PinnedSymbol` carries
  `assetClass`) suggests `AAPL/equity` and a hypothetical `AAPL/crypto` are distinct — and the remove handler
  would delete both if they ever coexisted. Today the add-guard prevents that state, so it is latent.
- **Impact:** Latent inconsistency: the React key and the remove predicate assume symbol-uniqueness while the
  schema models `(symbol, assetClass)` as the identity (mirroring how `fields` are keyed by
  `sector+assetClass`). If the backend ever returns a pool with the same symbol under two classes, the UI
  mis-keys and mass-removes.
- **Fix:** Decide the identity. Either enforce symbol-global-uniqueness explicitly (document it, keep
  current code) or key/dedupe/remove pinned by `symbol+assetClass` to match the `fields` treatment and the
  schema.

### FE-R2-06 — Medium [Issue] `AgentSwarm` still re-derives synthesis math client-side (`DIRECTION_SCORE`, net, stance) instead of using the shared primitives
- **Location:** `frontend/src/components/sections/AgentSwarm.tsx:14,33-39,57`
- **What:** Round 1 (FE-08) hoisted `DIRECTION_SCORE` / `actionFromNet` / `agreementOf` into `@gtas/shared`
  and the mock now imports them. But `AgentSwarm` still declares its **own** local
  `const DIRECTION_SCORE = { long: 1, short: -1, neutral: 0 }` (line 14) and recomputes a per-agent net +
  stance threshold (`net > 0.1 ? "long" : net < -0.1 ? "short" : "neutral"`, line 57). This is a *different*
  computation from the recommendation-level synthesis (it is per-agent confidence-weighted net), so it is not
  strictly duplicated logic, but it duplicates the `DIRECTION_SCORE` constant that now lives in shared and
  re-implements ad-hoc thresholds that can drift from the shared `actionFromNet` bucketing.
- **Impact:** Two definitions of `DIRECTION_SCORE`; the per-agent stance arrow can disagree in spirit with
  the shared action thresholds. Maintenance smell rather than a visible bug.
- **Fix:** Import `DIRECTION_SCORE` from `@gtas/shared` in `AgentSwarm` (delete the local copy). Consider a
  shared helper for the per-agent net→stance bucketing if it should track `actionFromNet`.

### FE-R2-07 — Medium [Issue] Health query failure is silently treated as `agentMode: "stub"`, which can mislabel a live backend as "demo data"
- **Location:** `frontend/src/App.tsx:50-55,198-199`; `frontend/src/components/layout/TopBar.tsx:51-59`
- **What:** `healthQuery` uses `retry: false` and `staleTime: Infinity`. If `/api/health` errors transiently
  on first load (cold start, brief proxy hiccup), `healthQuery.data` is `undefined` and the badge falls back
  to `agentMode ?? "stub"`. Because `staleTime` is `Infinity` and there is no `refetchOnWindowFocus`/retry,
  the failed health result is never re-fetched for the life of the page — so even after the backend is fully
  up and serving real runs, the TopBar can permanently read "demo data" while the dashboard shows a real run
  (`dataSource === "live"`). The two states are computed from independent queries with different fetch
  lifecycles.
- **Impact:** The live/demo badge — the round-1 honesty fix (FE/INT-07) — can lie in the *safe* direction
  (label live as demo), undermining the very disclosure it was added for. Low likelihood but sticky once it
  happens.
- **Fix:** Give `healthQuery` at least `retry: 1`/a finite `staleTime` so a transient first-load failure
  self-heals, or derive the badge from a single source. Alternatively, when `dataSource === "live"` but
  `agentMode` is unknown, prefer showing "live" (the content is provably real).

---

### FE-R2-08 — Low [Dead code] `Sparkline.fill` round-1 removal was undone or never landed — re-check
- **Location:** `frontend/src/components/charts/Sparkline.tsx:1-46`
- **What:** Round 1 (FE-14) claimed the dead `fill` prop was removed. The current `Sparkline` has **no `fill`
  prop at all** (it always draws the area) — so that fix did land. Recording here only to confirm: there is
  no dead `fill` prop now. **No action needed** (kept for traceability against the round-1 claim).

### FE-R2-09 — Low [Dead code] `AreaChart` always draws the benchmark; the removed `showBenchmark` is gone but the benchmark is unconditional even when no point has one
- **Location:** `frontend/src/components/charts/AreaChart.tsx:25,38,63-70`
- **What:** Round 1 (FE-15) removed `showBenchmark`. Confirmed gone. However the benchmark line is now drawn
  unconditionally via `p.benchmark ?? p.value`: if **no** point carries a `benchmark`, the dashed line is
  drawn exactly on top of the equity line (benches == values), rendering a redundant dashed overlay. The sole
  caller (`Performance`) always supplies `benchmark`, so it is inert today.
- **Impact:** Latent: any future caller omitting `benchmark` gets a confusing dashed line glued to the equity
  line instead of no benchmark.
- **Fix:** Only render the benchmark path when at least one point has a defined `benchmark`
  (`points.some(p => p.benchmark !== undefined)`).

### FE-R2-10 — Low [Issue] `relativeTime` can emit `NaNm ago` for a malformed timestamp
- **Location:** `frontend/src/lib/format.ts:78-88`; consumers in `NewsFeed`, `DecisionJournal`, `UserDecisions`
- **What:** `new Date(iso).getTime()` is `NaN` for an unparseable string; `Math.round(Math.abs(NaN)/60000)`
  is `NaN`, so the function returns `"NaNm ago"`. Mock data is always valid, but live Finnhub `publishedAt`
  is consumed raw (see FE-R2-03), so a bad upstream timestamp surfaces here.
- **Impact:** Cosmetic "NaNm ago" string. Tied to FE-R2-03.
- **Fix:** Guard `Number.isNaN(t)` and return a fallback like `""` or `"recently"`; or validate news at the
  boundary (FE-R2-03), which also fixes this.

### FE-R2-11 — Low [Issue] Predictions "Recent calls" shows the first 4 by array order, which are the pending (ungraded) ones
- **Location:** `frontend/src/components/sections/Predictions.tsx:82`; data `frontend/src/mock/dashboard.ts:310-313`
- **What:** Predictions are generated with `i < 2` ⇒ pending (ungraded) and `i >= 2` ⇒ graded.
  "Recent calls" does `predictions.slice(0, 4)`, i.e. indices 0–3 → the two pending ones first, then two
  graded. The list isn't sorted by `predictedAt`, so "Recent" is really "first-generated," and it leads with
  pending rows that show no return.
- **Impact:** The "Recent calls" mini-list under a track-record panel leads with un-actionable pending rows.
  Minor UX/credibility nit.
- **Fix:** Sort by `predictedAt` desc before slicing (and/or prefer graded rows), so "Recent calls" reflects
  recency and shows realized returns.

### FE-R2-12 — Low [Issue] `DecisionJournal` timeline dot uses raw hex colors instead of semantic tokens
- **Location:** `frontend/src/components/sections/DecisionJournal.tsx:28-32`
- **What:** The status dot background is hardcoded hex (`#94a3b8` / `#38bdf8` / `#6b7490`) rather than the
  project's `SEMANTIC` palette / Tailwind tokens used everywhere else (e.g. `StatusBadge` uses
  `info/flat/edge` token classes). Off-theme-by-hardcoding, the same class of issue round 1 fixed for
  `FeedbackButtons` (FE-21).
- **Impact:** Visual-consistency drift; if the theme palette changes these dots won't follow.
- **Fix:** Use `SEMANTIC.info` / `SEMANTIC.fgSubtle` (or the `flat` token) to match `StatusBadge`'s mapping.

### FE-R2-13 — Low [Issue] News sentiment bar segments still rely on `title` (not exposed to keyboard/AT) for per-segment values
- **Location:** `frontend/src/components/sections/DataAnalysis.tsx:58-72`
- **What:** Round 1 (FE-13) added a container `role="img"` + `aria-label` summarizing counts (good — the bar
  as a whole is now described). But each `<div>` segment still only has a `title` for its individual value,
  and `title` is unreliable for keyboard/AT. This is a partial fix; the aggregate label covers the
  colorblind-distinguishability concern at the bar level, and the legend below double-encodes with text, so
  this is now minor.
- **Impact:** Minor; the legend already provides the per-segment numbers in text, so AT users are covered by
  the legend + aria-label. Recording as a residual of FE-13.
- **Fix:** Optional — drop the now-redundant per-segment `title`, or keep as-is (the legend suffices).

### FE-R2-14 — Low [Issue] `formatSignedPct` renders "-0.0%" for tiny negative fractions
- **Location:** `frontend/src/lib/format.ts:49-52`
- **What:** For `value` in `(-0.0005, 0)`, `sign` is `""` but `(value*100).toFixed(1)` rounds to `"-0.0"`,
  yielding `"-0.0%"`. Symmetric tiny positives render `"+0.0%"`.
- **Impact:** Cosmetic; a "-0.0%" reads oddly in alpha/return cells.
- **Fix:** Normalize near-zero to `0` before formatting (e.g. `const v = Object.is(value, -0) || Math.abs(value) < 5e-4 ? 0 : value`).

---

### Reviewed and confirmed NOT defective (round-1 fixes that hold up)
- **Watchlist adopt logic** (`Watchlist.tsx:57-83`): `dirty` is computed against the **adopted** snapshot
  (not the last fetch); the effect only adopts when `adopted === null` OR (`!dirty` AND
  `pool.updatedAt !== adopted.updatedAt`). No adopt-loop (the `updatedAt` guard stops re-adopting identical
  state), no draft-wipe on refetch (dirty blocks adoption), and the session-fallback `POOL_EPOCH` stamp can't
  masquerade as newer. Correct.
- **`usePool` shared key** (`usePool.ts`): single definition, `retry: false`; Watchlist's `setQueryData`
  after a mutation keeps MarketData in sync. MarketData reads only the *saved* pool (unsaved Watchlist edits
  are local state), which is the intended behavior. Correct.
- **`manualRun` plumbing** (`App.tsx:46-70`, `useDashboard.ts:19-48`): query key includes
  `manualRun?.id`; manualRun is preferred only when newer-or-equal than the fetched run; the
  `invalidateQueries(["dashboard"])` prefix-matches the seeded key. A triggered run renders even without a
  DB. Correct.
- **TopBar live/demo badge** (`TopBar.tsx:51-59`): "live" only when `agentMode === "live" && dataSource ===
  "live"` — never labels mock as live. (The *failure mode* is the safe-direction mislabel in FE-R2-07.)
- **Per-symbol notes/feedback keying** (`TodayRecommendation.tsx:39-45,209,221-225,239`): `notes` and
  `logged` are `Record<symbol, …>`; switching tabs reads `notes[rec.symbol]`; `FeedbackButtons` is keyed
  `${run.id}-${rec.symbol}` so per-symbol feedback state never leaks. Correct.
- **Tour modal** (`Tour.tsx:60-104`): `aria-modal`, backdrop, focus trap, Escape, focus restore, and step
  navigation only from button handlers (not an effect fighting manual nav). The open-effect resets step+view.
  Correct.
- **Popover** (`Popover.tsx`): portaled to `<body>` (no block-in-`<span>`), focus-into-panel, Tab trap,
  Escape/outside-click close + focus restore, repositions on scroll/resize, `useId` panel id. Correct.
- **Term/Learn deep-link** (`Term.tsx:35-53`, `Learn.tsx:15-48`): two paths — sessionStorage read on
  Learn mount (navigated-here) and the `gtas:learn-term` CustomEvent (already-on-Learn, no remount). Both
  call `focusTerm` → scroll + 2.5s highlight. `parseHash` accepts `learn`. Correct.
- **`useHashView.navigate`** (`useHashView.ts:27-30`): `useCallback`-stable identity, safe in effect deps;
  handles the already-on-hash case. Correct.
- **Chart `useId` gradient ids** (`PriceChart`, `AreaChart`, `Sparkline`): unique per instance. Correct.
- **MarketData loading/error states** (`MarketData.tsx:71-95`): explicit pool-loading / pool-error /
  empty / candles-loading / candles-error / synthetic-warning branches. Correct.
- **`avgConfidence`** (`App.tsx:104-108`): mathematically-correct mean; empty ⇒ 0. Correct.

### Cross-checks
- `pnpm --filter @gtas/frontend run typecheck` — clean.
- `pnpm lint` (biome over 110 files) — clean, no fixes.
