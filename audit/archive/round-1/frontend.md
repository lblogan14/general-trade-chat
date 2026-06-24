# Frontend audit — React 19 + Vite + Tailwind v4 + TanStack Query

**Summary.** The frontend is a clean, well-organized mock-driven trading dashboard with a strong beginner-education layer. The most material problems are accessibility regressions in the hand-rolled `Popover` (no focus management / trap / focus restore — used for every inline term and section help) and the `Tour` dialog (no focus trap, no Escape, no focus restore, not modal), plus invalid DOM nesting from the `Popover` rendering a block `role="dialog"` inside a `<span>`. There is a real functional bug in `FeedbackButtons` (error UI is dead because the mutation can never fail, and it uses an off-theme color palette). A chunk of `lib/api.ts` is dead now that the dashboard is mock-driven, and several utility exports/props are unused. Mock data has internal inconsistencies (hardcoded prediction stats that contradict the generated predictions and each other) and duplicates synthesis aggregation logic that the backend will also own. None are crash-level on the happy path, but the a11y items are significant for the stated beginner audience.

**Counts by severity:** Critical 0 · High 5 · Medium 8 · Low 9 (22 findings)

---

### FE-01 — High [Bug] Popover has no focus management, focus trap, or focus restore
- **Location:** `frontend/src/components/ui/Popover.tsx:21-74`
- **What:** The popover renders `role="dialog"` but never moves focus into the panel on open, provides no focus trap, and does not restore focus to the trigger on close. Escape and outside-click close it, but a keyboard user who opens it cannot reach the panel content (e.g. the "Learn more →" link in `Term`) without tabbing through the entire rest of the page, and after closing, focus is lost.
- **Impact:** Per W3C dialog/tooltip guidance, an interactive popup containing a link/button must manage focus. This is the shared primitive behind every inline `<Term>`, every section "?" help icon, and the top-bar "New here?" menu — so the defect is pervasive for keyboard and screen-reader users, who are exactly the beginners this app targets.
- **Fix:** On open, focus the panel (or its first focusable child) via a ref; trap Tab/Shift+Tab within the panel while open; on close, restore focus to the trigger button. Add `aria-modal` only if truly modal — for a non-modal popover, a roving-focus + restore pattern is sufficient. Consider `role="tooltip"` for the read-only section-help and a true dialog only where there are interactive children.

### FE-02 — High [Bug] Tour dialog: no focus trap, no Escape, no focus restore, not modal
- **Location:** `frontend/src/components/Tour.tsx:68-117`
- **What:** The tour container is `role="dialog"` with `aria-label` but: it is not `aria-modal`, has no overlay/backdrop, does not trap focus (Tab leaves into the dashboard behind it), has no Escape-to-close handler, and does not restore focus to the launcher when closed. It only `autoFocus`es the primary button on first mount; navigating steps does not re-manage focus.
- **Impact:** A keyboard/screen-reader user can tab out of the tour into the live dashboard underneath while the tour still claims to be a dialog; Escape does nothing; on dismissal focus is dropped to `<body>`. This violates the modal dialog pattern and degrades the first-run experience for the beginner audience.
- **Fix:** Add `aria-modal="true"`, trap focus within the card while open, handle Escape → `onClose`, and restore focus to the element that opened it (the Help menu "Take the tour" button or the auto-open path). Re-focus the heading or primary button on step change.

### FE-03 — High [Bug] FeedbackButtons error UI is dead; mutation can never fail
- **Location:** `frontend/src/components/FeedbackButtons.tsx:17-31,60`
- **What:** `mutationFn` wraps `api.sendFeedback` in `try/catch` and, on failure, awaits a 300ms timeout and resolves normally. Because the catch swallows every error and the function always resolves, `mutation.isError` is permanently `false` and the "Could not send feedback." message (line 60) is unreachable dead code. Every click flips the component to the `isSuccess` "Thanks — feedback recorded." state even when the backend is down or returns 500.
- **Impact:** Users are told feedback was recorded when it silently failed (the feedback loop is a stated core feature). The error branch is dead code that gives a false sense of robustness.
- **Fix:** Either rethrow in the catch so `isError` can surface (and keep the local-accept path explicit/separate), or remove the dead `isError` branch and rename the success copy to reflect "recorded locally" semantics.

### FE-04 — High [Issue] No navigation on viewports below `lg`
- **Location:** `frontend/src/components/layout/Sidebar.tsx:31`; `frontend/src/components/layout/TopBar.tsx` (no nav)
- **What:** The `<aside>` nav is `hidden ... lg:flex`, so it disappears below the `lg` breakpoint. The `TopBar` contains no hamburger/menu and no alternative nav. Hash routing still works via URL, but there is no in-app way to switch views on phones/tablets.
- **Impact:** On mobile/tablet the user is locked to whatever view the hash resolves to (default `today`) with no way to reach Agents, Performance, Learn, etc. The education content (Learn) is unreachable on mobile via UI.
- **Fix:** Add a mobile nav: a hamburger in `TopBar` that opens the same `NAV` list in a drawer/sheet below `lg`, or render a horizontally-scrollable tab bar.

### FE-05 — High [Bug] Invalid DOM nesting: block `role="dialog"` rendered inside a `<span>`
- **Location:** `frontend/src/components/ui/Popover.tsx:50-71`
- **What:** The root is `<span>` and the open panel is a `<div role="dialog">` containing block `<p>`/`<a>` children (`Term.tsx:26-38`, `Panel.tsx:46-48`). A `<div>` is not valid phrasing content, so a block `<div>` nested inside `<span>` is invalid HTML. In KpiStrip the `<Term>` triggers sit inside a `<div>` label, but in `Performance.tsx:67` the two `<Term>` popovers sit inside a `<div className="flex ... text-xs">` and in `TodayRecommendation.tsx:82` inside a `<div className="flex justify-between">` — in all cases the dialog `<div>` ends up inside the `Popover`'s wrapping `<span>`.
- **Impact:** Browsers will reparent/auto-close the invalid nesting in some cases, hydration mismatches/React warnings are possible, and the markup is non-conforming. The risk is highest if a `<Term>` is ever placed inside a true `<p>` (phrasing-only) — see FE-12.
- **Fix:** Make the `Popover` root a `<span>` only for the trigger, and portal the dialog panel to `document.body` (or render it as a sibling outside phrasing context), or change the panel to inline elements. Portaling also fixes clipping/overflow.

---

### FE-06 — Medium [Bug] Mock prediction stats are hardcoded and contradict the generated data
- **Location:** `frontend/src/mock/dashboard.ts:244-287`
- **What:** Only 6 predictions are generated (`length: 6`, with `i > 1` graded ⇒ 4 graded), but `predictionStats` hardcodes `total: 42, graded: 34, correct: 22, accuracy: 22/34`. Additionally `byAgent` graded counts are `30, 31, 32` (sum 93) which is inconsistent with both `graded: 34` and the per-row total. `avgReturn` is computed from the *real* `gradedPreds` while the headline counts are fabricated.
- **Impact:** The Predictions panel shows "22/34 correct" and per-agent "30/31/32 graded" while the scatter and "Recent calls" list show only ~4 graded items — a visible internal contradiction undermining trust in a section whose whole purpose is track-record credibility.
- **Fix:** Derive `total/graded/correct/accuracy/byAgent.graded` from the generated `predictions` (and bump the generated count if a larger sample is desired) so all numbers agree.

### FE-07 — Medium [Issue] Term "Learn more →" does not scroll to or highlight the specific term
- **Location:** `frontend/src/components/ui/Term.tsx:33-38`; targets exist at `frontend/src/components/sections/Learn.tsx:85` (`id={term-${e.id}}`)
- **What:** Each glossary card in Learn already has a unique anchor `id="term-<id>"`, but the popover's "Learn more →" link points to `#learn` (the section), not `#term-<id>`. There is also no highlight of the landed-on term.
- **Impact:** Clicking "Learn more" for, say, "Alpha" dumps the user at the top of a long glossary with no indication where the relevant entry is — defeating the progressive-disclosure design and the existing per-term anchors.
- **Fix:** Point the link at `#term-${id}` (the `Term` already has `id`), and add a transient highlight (e.g. `:target` styling or a focus ring on the targeted `<article>`). Note hash routing treats unknown hashes as `today`; ensure navigating to `#term-...` still resolves the view to `learn` (e.g. parse a `learn#term-x` form or set view then scroll).

### FE-08 — Medium [Issue] Duplicated synthesis/aggregation logic between mock and backend (two sources of truth)
- **Location:** `frontend/src/mock/dashboard.ts:81-100,162-166` (`DIRECTION_SCORE`, `actionFromNet`, `agreementOf`, net/conviction) and re-derived again in `frontend/src/components/sections/AgentSwarm.tsx:14,33-39`
- **What:** The action-from-net thresholds, direction scoring, confidence-weighted net, and agreement bucketing are implemented in the mock generator and then partially re-implemented in `AgentSwarm` (its own `DIRECTION_SCORE` and net computation). The same synthesis will also live in the backend per the README. Three copies can drift.
- **Impact:** When the real backend lands, the displayed agent net/stance (computed client-side in `AgentSwarm`) can disagree with the recommendation's `action`/`conviction` (computed server-side), and the mock's thresholds can silently diverge from production.
- **Fix:** Move the synthesis primitives (`DIRECTION_SCORE`, `actionFromNet`, net/conviction, `agreementOf`) into `@gtas/shared` and import them in both the mock and `AgentSwarm`, so there is a single source of truth.

### FE-09 — Medium [Issue] `useDashboard` artificial 550ms delay ships to all consumers
- **Location:** `frontend/src/lib/useDashboard.ts:14-18`
- **What:** Every dashboard fetch (including refetch on "Run swarm now") sleeps 550ms before returning synchronous mock data.
- **Impact:** A fixed latency penalty on every interaction purely to exercise skeletons. Once a real backend is wired this stacks on top of network latency unless removed, and it makes the app feel sluggish.
- **Fix:** Gate the delay behind a dev/demo flag (or remove it). At minimum drop it for refetches.

### FE-10 — Medium [Issue] `relativeTime` is computed from `Date.now()` at render time
- **Location:** `frontend/src/lib/format.ts:85`; consumers `DecisionJournal.tsx:35`, `UserDecisions.tsx:103`, `NewsFeed.tsx:59`
- **What:** `relativeTime(iso, now = Date.now())` defaults `now` to call time, and all consumers omit the argument. Strings like "3m ago" are frozen at the render that produced them and never tick; they also vary nondeterministically between renders, which is hostile to snapshot tests.
- **Impact:** Stale relative times until an unrelated re-render; values silently shift as the day's mock `now` and the wall clock diverge. Not a crash, but a correctness/UX smell.
- **Fix:** Pass a single shared "now" (e.g. the snapshot's `generatedAt` or a context clock) so relative times are consistent and deterministic, and/or refresh on an interval if live ticking is desired.

### FE-11 — Medium [Dead code] `api.listRuns`, `api.getRun`, `api.triggerRun`, `api.health` are never called
- **Location:** `frontend/src/lib/api.ts:24-29`
- **What:** Only `api.sendFeedback` is referenced (in `FeedbackButtons`). `health`, `listRuns`, `getRun`, and `triggerRun` have no callers now that the dashboard is mock-driven (confirmed by repo-wide search). Their sole reason for the `ListRunsResponse`, `RecommendationRun`, and `TriggerRunInput` imports (lines 2-6) is these dead functions.
- **Impact:** Dead surface area that can rot relative to the backend contract; misleading about what the UI actually does.
- **Fix:** Remove the unused methods (and now-unused type imports), or keep a single documented stub and delete the rest until the real wiring lands.

### FE-12 — Medium [Bug] `Term` (block popover) is safe in current call sites but unsafe by contract
- **Location:** `frontend/src/components/ui/Term.tsx:15-40`; call sites `KpiStrip.tsx:49,59,67,72,77,87`, `Performance.tsx:67`, `TodayRecommendation.tsx:82`
- **What:** Per the audit question: across all current call sites, `<Term>` is placed inside `<div>`/`<>` containers (KpiStrip labels, a `flex` div in Performance, a `flex` div in TodayRecommendation) — never directly inside a `<p>`. So there is no live `<p><div></div></p>` violation today. However, `Term`'s own contract ("inline jargon term") invites placement inside paragraph text, and doing so would produce invalid nesting (see FE-05). The block `<p>` children inside the dialog are the root issue.
- **Impact:** Latent landmine: the first time someone wraps a glossary term inside body copy (a `<p>`) — the natural use — they get invalid DOM and hydration warnings.
- **Fix:** Fix at the source via FE-05 (portal the dialog), making `Term` safe in any phrasing context.

### FE-13 — Medium [Issue] News sentiment bar conveys meaning by color alone
- **Location:** `frontend/src/components/sections/DataAnalysis.tsx:58-69`
- **What:** The stacked sentiment bar encodes bullish/neutral/bearish purely by background color with only a `title` tooltip; there is no text/pattern label on the segments themselves. (The legend below lists labels, but the bar itself is color-only and `title` is not reliably exposed to keyboard/AT.)
- **Impact:** Colorblind users can't distinguish the bar segments without hovering; the rest of the app is careful to double-encode (arrows/signs) but this widget is not.
- **Fix:** Add visible labels/percentages or distinct patterns to segments, or `aria-label` per segment, consistent with the app's stated CVD-safe convention.

---

### FE-14 — Low [Dead code] `Sparkline.fill` prop is never set to `false`
- **Location:** `frontend/src/components/charts/Sparkline.tsx:6,9,33`; only caller `KpiStrip.tsx:63` omits it
- **What:** `fill` defaults to `true` and no caller ever passes it. The conditional `{fill && ...}` branch's `false` path is unexercised.
- **Impact:** Dead prop / config surface.
- **Fix:** Remove the prop or use it.

### FE-15 — Low [Dead code] `AreaChart.showBenchmark` prop is never set to `false`
- **Location:** `frontend/src/components/charts/AreaChart.tsx:12,16`; only caller `Performance.tsx:75` omits it
- **What:** `showBenchmark` defaults `true` and is never passed by the single caller, so the `false` branches (lines 24,37-39,64-73) are dead.
- **Impact:** Dead branch / unused prop.
- **Fix:** Remove the prop, or actually expose a toggle.

### FE-16 — Low [Dead code] `formatCurrency` `cents` param and `currencyFmtCents` are unused
- **Location:** `frontend/src/lib/format.ts:38-47`
- **What:** No caller passes `cents = true`; `currencyFmtCents` is only referenced by that unused path.
- **Impact:** Dead code.
- **Fix:** Remove `cents`/`currencyFmtCents` until needed.

### FE-17 — Low [Dead code] `SEMANTIC.flat` is exported but unused
- **Location:** `frontend/src/lib/palette.ts:36` (`flat: "#94a3b8"`)
- **What:** Repo-wide search finds no consumer of `SEMANTIC.flat` (charts use `gain/loss/up/down/edge/fgSubtle/brand/info`; `flat` color is reached via the `--color-flat` Tailwind token instead, e.g. `text-flat`).
- **Impact:** Dead export.
- **Fix:** Remove `flat` from `SEMANTIC` (the Tailwind token covers UI usage).

### FE-18 — Low [Dead code] `agreementLabel` is exported but only used by tests
- **Location:** `frontend/src/lib/format.ts:22-31`
- **What:** `AGREEMENT_LABELS`/`agreementLabel` are referenced only in `format.test.ts`. The UI renders `rec.agentAgreement` raw (`TodayRecommendation.tsx:76`) and styles it via its own `AGREEMENT_STYLE` map, never using `agreementLabel`.
- **Impact:** Dead-in-app utility (kept alive only by its test).
- **Fix:** Either use it where agreement is rendered (for the capitalized label) or remove it and its test.

### FE-19 — Low [Issue] `Donut`/`Scatter` `.map` keys can collide on duplicate data
- **Location:** `frontend/src/components/charts/Donut.tsx:39` (`key={seg.label}`); `frontend/src/components/charts/Scatter.tsx:58` (`key={`${p.label}-${p.predicted}-${p.actual}`}`)
- **What:** `Donut` keys segments by `label` (symbol); `Scatter` keys by `label+predicted+actual`. Today the donut's segments are unique symbols and scatter inputs are unlikely to fully collide, but two predictions for the same symbol with identical computed `predicted` and `actual` would produce a duplicate React key.
- **Impact:** Potential duplicate-key warnings / reconciliation glitches if inputs ever repeat (e.g. backend returns two graded calls on one symbol with equal rounded values).
- **Fix:** Key by a stable unique id (segment index for the donut; prediction `id` threaded into `ScatterPoint` for the scatter).

### FE-20 — Low [Issue] Hash router treats `learn` view but Term anchors/unknown hashes fall back to `today`
- **Location:** `frontend/src/lib/useHashView.ts:6-9,26-29`
- **What:** `parseHash` strips `#/` and only accepts exact `NAV` ids; anything else (including a future `#term-pnl`) resolves to `today`. The `navigate` function compares the raw hash to the id and only calls `setView` when they already match — correct, but it means deep-linking to a term anchor (FE-07) won't select the Learn view.
- **Impact:** Blocks a clean fix for FE-07 and silently swallows unknown hashes.
- **Fix:** Support a compound form (e.g. `learn` view + a separate sub-anchor) or special-case `term-*` hashes to select `learn` and scroll.

### FE-21 — Low [Issue] `FeedbackButtons` uses an off-theme color palette
- **Location:** `frontend/src/components/FeedbackButtons.tsx:30,34,40,47,55,60`
- **What:** This component uses raw Tailwind `zinc-*`, `green-50/600`, `red-50/600` and `dark:` variants, whereas the rest of the app uses the semantic design tokens (`fg`, `edge`, `gain`, `loss`, `raised`, etc.) on a permanently-dark theme (`html { color-scheme: dark }`). The `dark:` variants never trigger (no `dark` class strategy is configured), so it renders with light-mode `zinc`/`green`/`red` colors that clash with the terminal theme.
- **Impact:** Visual inconsistency — the feedback widget looks foreign (light borders, light hover backgrounds) inside the dark dashboard.
- **Fix:** Restyle with the project's semantic tokens (`border-edge`, `text-gain`, `hover:bg-gain/10`, etc.), matching the "Your call" buttons right above it.

### FE-22 — Low [Issue] `agreementOf` computed twice per recommendation
- **Location:** `frontend/src/mock/dashboard.ts:172,179`
- **What:** `agreementOf(signals)` is invoked once in the `summary` template string and again for `agentAgreement`, recomputing the same filter/count work.
- **Impact:** Trivial redundant computation; minor smell.
- **Fix:** Compute once into a local and reuse.

---

### Reviewed and found NOT defective
- **`avgConfidence` reduce** (`App.tsx:65-69`): `flatMap(...).reduce((s,x,_,arr) => s + x.confidence/arr.length, 0)` is a mathematically correct mean (each term divided by the total count, summed). Empty signals ⇒ reduce returns the `0` seed ⇒ `formatPct(0)` = "0%". No NaN, no off-by-one. Correct.
- **Mock `uuid`** (`dashboard.ts:39-43`): produces a conforming v4 shape (8-4-4-4-12, version nibble `4`, variant `8-b`); satisfies `runId: z.string().uuid()`. Note the snapshot is never `parse()`d at runtime, so even a malformed id would not throw — but it is valid.
- **`crypto.randomUUID`** (`App.tsx:50`): used only in a click handler (`logDecision`), in a browser context that supports it under HTTPS/localhost; acceptable for this app (would only fail on insecure-origin legacy browsers).
- **`hostOf` try/catch** (`NewsFeed.tsx:11-17`): correctly guards `new URL()` and falls back to `"link"`; the mock always supplies valid absolute URLs, so the fallback is defensive-only. Fine.
- **Hooks rules**: no conditional hooks; `Tour`'s effects have correct deps; `useHashView`/`Popover` effect cleanups are correct. No stale-closure issues spotted (handlers read latest state via functional updates).
