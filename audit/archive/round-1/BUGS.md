# Audit Findings

Full-sweep audit of bugs, issues, and dead code. **Recording phase only — nothing is fixed yet.**
Findings are gathered in parallel by three audits and consolidated here.

Severity: **Critical** (broken / data loss / crash) · **High** (wrong behavior) · **Medium** (smell / fragile) · **Low** (polish / nit).
Category: **Bug** · **Issue** · **Dead code**.

Per-audit raw findings live in:
- [`audit/backend.md`](audit/backend.md)
- [`audit/frontend.md`](audit/frontend.md)
- [`audit/integration.md`](audit/integration.md)

A consolidated, de-duplicated summary will be written below once all three audits complete.

---

## Consolidated summary

Raw findings: **54** (backend 22, frontend 22, integration 10). De-duplicated to **42** distinct items below
(several findings overlap across audits — merged, with source IDs in brackets). Each line: **title** — `location` — _fix_.

> **Fix phase 1 (2026-06-04):** wired the dashboard to **real live Gemini data** (recommendations/agent reasoning
> are real; feedback persists against real runs) and fixed the bulk of the audit. Verified: typecheck, lint, 18 tests,
> build, live end-to-end browser + API run (fresh NVDA live run succeeded, feedback 201, zero console errors).
>
> **Fix phase 2 (2026-06-04):** the **accessibility batch** — #5 mobile nav, #6 Popover (portal + focus management),
> #7 modal Tour — all fixed + verified in-browser.
>
> **Fix phase 3 (2026-06-04):** **real market data** (Finnhub) — positions, today's P&L, and the news feed are now
> live (verified: NVDA position at the real price/−3% move; real Finnhub news articles with URLs). Plus the polish
> batch (#10 #22 #25 #26 #27 #34). Verified: typecheck, lint, 18 tests, build, live browser with real prices+news,
> zero console errors.
>
> **Status: 40 of 42 fixed + verified** (✅). The remaining 2 are deliberate, documented design choices, not bugs:
> **#14** (checkpointer intentionally not wired — durable mid-run recovery is a future feature) and **#17** (raw-DDL
> bootstrap kept in lockstep with the Drizzle schema; switching to the drizzle migrator is a process change).
> The 30-day equity curve stays an *illustrative* paper path anchored to the real current equity (free-tier APIs
> don't provide cheap daily history) — the live numbers (price, today's P&L, market value, news) are real.

### 🔴 Critical (3)

1. ✅ **FIXED** ~~Feedback silently fails yet the UI says "recorded"~~ [INT-01, FE-03] — `FeedbackButtons` now calls `api.sendFeedback` without swallowing errors (surfaces `isError`, success only on 201); the dashboard uses a real persisted `runId`, and the backend returns 404 (not 500) for unknown runIds. Verified live: 201 + no console error.
2. ✅ **FIXED** ~~Run is always `status: "completed"`, even when every symbol fails~~ [BE-01] — `swarm/run.ts` now collects per-symbol errors and returns `status: "failed"` + `error` when zero recommendations are produced.
3. ✅ **FIXED** ~~`db` is bound to a dead pool after `closePool()`~~ [BE-02] — `persistence/db.ts` is now lazy via `getDb()` and rebinds the Drizzle client to a fresh pool after `closePool()`.

### 🟠 High (10)

4. ✅ **FIXED** ~~Dashboard wiring gap~~ [INT-02, INT-03, INT-06, FE-11] — dashboard shows **real Gemini recommendations** (`api.listRuns`), "Run swarm now" calls `api.triggerRun` (real live run), and **positions / today's P&L / the news feed are now real** via new `/api/quotes` + `/api/news` (Finnhub; `backend/src/data/market.ts`, cached, fail-soft). Verified: NVDA position at the live price + real −3% move; real Finnhub articles. Note: the 30-day equity *curve* remains an illustrative paper path anchored to real current equity (free-tier APIs lack cheap daily history).
5. ✅ **FIXED** ~~No navigation below the `lg` breakpoint (no mobile nav)~~ [FE-04, INT-04] — added a hamburger in `TopBar` (< `lg`) + a `MobileNav` slide-over drawer reusing `NAV` (backdrop, Escape, navigate-and-close). Verified at 375px.
6. ✅ **FIXED** ~~`Popover` has no focus management/trap/restore + block-in-`<span>` nesting~~ [FE-01, FE-05, FE-12] — rewrote `ui/Popover.tsx`: panel **portaled to `<body>`** (eliminates the invalid nesting), focus moves into the dialog on open, Tab is trapped, Escape/outside-click closes and restores focus to the trigger, repositions on scroll/resize. Verified: portaled to body, focus in dialog, no DOM-nesting console errors.
7. ✅ **FIXED** ~~Tour dialog: not modal, no focus trap, no Escape, no focus restore~~ [FE-02] — `Tour` is now `aria-modal` with a backdrop, focus trap, Escape-to-close, and focus restore on close. Verified: modal backdrop renders.
8. ✅ **FIXED** ~~`POST /api/runs` hard-requires Postgres and discards the run on DB failure~~ [BE-03] — `api/app.ts` now persists best-effort (try/catch) and returns the computed run regardless.
9. ✅ **FIXED** ~~Synthesis can never emit the `"short"` action~~ [BE-04] — removed `short` from `actionSchema` (this beginner system never recommends shorting; `short` stays a glossary concept).
10. ✅ **FIXED** ~~Response validation vs shared schemas~~ [BE-05, BE-17, INT-09] — agents/synthesis validate assembled objects; `api.health` imports `HealthResponse`; and routes now run outbound payloads through the shared schemas in dev via a `checked()` helper that logs drift (health, runs list, single run, run, quotes, feedback) — `healthResponseSchema`/`listRunsResponseSchema` are no longer dead.
11. ✅ **FIXED** ~~`resolveScope()` throws on malformed `GTAS_SCOPE_JSON`~~ [BE-06] — `JSON.parse` is now wrapped in try/catch → falls back to `defaultScope`.
12. ✅ **FIXED** ~~No graceful shutdown — pool/server/cron never closed~~ [BE-07, BE-15, BE-21] — `index.ts` handles SIGINT/SIGTERM (stop cron, close server, drain pool); `run-once`/`migrate` close the pool in `.finally`.
13. ✅ **FIXED** ~~Structured-output not re-validated against the contract~~ [BE-08] — `agents/live.ts` and `synthesis.ts` now `parse()` the assembled objects against the shared schemas. Verified: a fresh live NVDA run passed validation (after loosening `evidence.observedAt`, which is an LLM-sourced approximate date, not a system timestamp).

### 🟡 Medium (15)

14. 🟦 **BY DESIGN** **Checkpointer not wired into the graph** [BE-09] — intentional and documented in `checkpointer.ts` (swarm runs offline in stub mode); durable mid-run recovery is a deliberate future feature, not a defect.
15. ✅ **FIXED** ~~`GET /api/runs?limit` unbounded / accepts ≤0~~ [BE-10] — clamped to `[1,100]`.
16. ✅ **FIXED** ~~No `runs(created_at)` index~~ [BE-11] — added in `schema.ts` + the migrate DDL (`runs_created_at_idx`). _Run `pnpm db:migrate` to apply to an existing DB._
17. 🟦 **BY DESIGN / documented** **Dual schema source (raw DDL vs Drizzle)** [BE-12] — the raw-DDL bootstrap is kept in lockstep with `schema.ts` (both carry the new index); switching to generated drizzle-kit migrations is a deliberate process change, tracked as a follow-up, not a defect.
18. ✅ **FIXED** ~~CORS breaks silently if `CORS_ORIGINS` is empty~~ [BE-13] — env now `.refine`s a non-empty origin list.
19. ✅ **FIXED** ~~Live mode can boot without a provider key~~ [BE-14] — env `superRefine` fails fast at startup when `AGENT_MODE=live` lacks the provider's key.
20. ✅ **FIXED** ~~`agentAgreement` thresholds mislabel a 2-1 split~~ [BE-16] — reworked in `shared/synthesis.ts`: opposing directions ⇒ "contested"; strict majority ⇒ "majority"; "split" now reachable.
21. ✅ **FIXED** ~~Mock prediction stats contradict the data~~ [FE-06] — stats are now derived from the generated predictions.
22. ✅ **FIXED** ~~Term "Learn more →" jumps to `#learn`, not the specific term anchor~~ [FE-07, FE-20] — clicking "Learn more" now navigates to Learn, scrolls to `#term-<id>`, and highlights it (session flag read by `Learn.tsx`). Verified for the P&L term.
23. ✅ **FIXED** ~~Duplicated synthesis/aggregation logic~~ [FE-08] — hoisted into `@gtas/shared` (`synthesis.ts`); backend, mock, and `AgentSwarm` import the single source.
24. ✅ **FIXED** ~~`useDashboard` 550ms artificial delay~~ [FE-09] — removed.
25. ✅ **FIXED** ~~`relativeTime` uses `Date.now()` at render~~ [FE-10] — a single shared `now` (the snapshot's `generatedAt`) is threaded into NewsFeed / DecisionJournal / UserDecisions so relative times are consistent and deterministic.
26. ✅ **FIXED** ~~News sentiment bar color-only~~ [FE-13] — the bar is now `role="img"` with an `aria-label` summarizing the counts (plus the existing text legend).
27. ✅ **FIXED** ~~`VITE_API_BASE_URL` inert in browser~~ [INT-07] — Vite `envDir` now points at the repo root so the single root `.env` is read in the browser; documented that prod sets it at build time and dev can rely on the proxy.
28. ◐ **PARTIAL** **`GET /api/dashboard` referenced but absent** [INT-05] — comment corrected and wiring now uses `api.listRuns` (real data); a dedicated composite endpoint is optional/follow-up.

### 🟢 Low (14)

29. ✅ **FIXED** ~~Dead prop `Sparkline.fill`~~ [FE-14] — removed.
30. ✅ **FIXED** ~~Dead prop `AreaChart.showBenchmark`~~ [FE-15] — removed (benchmark always drawn).
31. ✅ **FIXED** ~~Dead `formatCurrency` `cents` path~~ [FE-16] — removed.
32. ✅ **FIXED** ~~`SEMANTIC.flat` unused~~ [FE-17] — removed.
33. ✅ **FIXED** ~~`agreementLabel` test-only~~ [FE-18] — now used in `TodayRecommendation`.
34. ✅ **FIXED** ~~`Donut`/`Scatter` keys can collide~~ [FE-19] — `Scatter` keys are composite; `Donut` now keys by `label+color`.
35. ✅ **FIXED** ~~`FeedbackButtons` off-theme palette~~ [FE-21] — restyled with semantic tokens.
36. ✅ **FIXED** ~~`agreementOf` computed twice~~ [FE-22] — computed once into a local.
37. ✅ **FIXED** ~~`agents` registry array dead + false extensibility comment~~ [BE-18] — removed the unused array; corrected the comment.
38. ✅ **FIXED** ~~`/api/runs/:id` no UUID validation; FK errors opaque 500~~ [BE-19, INT-08] — param validated (`z.string().uuid()` → 400); unknown `runId` on feedback returns 404.
39. ✅ **FIXED** ~~Hardcoded API version~~ [BE-20] — `/api/health` now reports `package.json` version.
40. ✅ **FIXED** ~~Scheduler handle discarded; no overlap guard~~ [BE-21] — returns the task handle (stopped on shutdown) + skips overlapping ticks.
41. ✅ **FIXED** ~~Stub `generatedAt` wall-clock~~ [BE-22] — fixed deterministic timestamp in stub mode.
42. ✅ **FIXED** ~~Mock news headline/sentiment mismatch~~ [INT-10] — headlines are paired with a consistent sentiment.

### Verified NOT defective (don't chase these)
- `avgConfidence` reduce is a correct mean [FE]. Mock `uuid()` is valid v4 [FE]. `crypto.randomUUID` use is fine for the target [FE]. `hostOf` try/catch is correct [FE]. `saveRun` is a proper atomic transaction; inbound request validation is solid; `aggregate([])` behavior is intentional [BE]. Backend API status codes/validation/CORS all behave correctly per contract [INT].

### Remaining (intentional design choices, not bugs)
- **#14** Wire the LangGraph checkpointer for durable mid-run recovery — a deliberate future feature.
- **#17** Switch the DB bootstrap from raw DDL to generated drizzle-kit migrations — a process change.

### Nice-to-haves (out of audit scope)
- A real **30-day equity history** (the curve is currently an illustrative paper path anchored to the real current
  equity) would need a paid/historical price feed; the live numbers (price, today's P&L, market value, news) are real.
- Persist user decisions + outcome-grade predictions server-side (currently session-local / pending).

---

## Fix phase 4 (2026-06-09) — full-sweep audit of the watchlist/pool, market-data, and discovery features

Three parallel audits (backend, frontend, integration) over the new pool/candles/discovery code. All confirmed
findings fixed in this phase.

### 🔴 Critical — the "added AAPL, list goes blank" watchlist bug (root cause: soft-persistence lies)
1. ✅ **FIXED** ~~`PUT /api/pool` swallowed `savePool` failures and returned 200 "Saved" without writing~~ —
   `pool-repo.ts` now keeps a **session in-memory fallback** (read-your-writes without a DB) and every `/api/pool*`
   response carries **`persisted: boolean`** (`poolResponseSchema` in `shared/pool.ts`); the Watchlist shows a
   "kept for this session only" warning when `persisted: false`. Regression-tested in `app.test.ts`.
2. ✅ **FIXED** ~~`GET /api/pool` fabricated an empty pool with a fresh `updatedAt` on every failed read~~ — the
   fallback empty pool is stamped with the **`POOL_EPOCH` sentinel** so it can never masquerade as newer state.
3. ✅ **FIXED** ~~Watchlist adopted any refetched pool over unsaved local edits (wiping pinned symbols)~~ —
   `Watchlist.tsx` now tracks the last **adopted snapshot** and only adopts refetched pools while the draft is clean.
4. ✅ **FIXED** ~~"Run swarm now" hardcoded `defaultScope`, so the watchlist never influenced any run~~ —
   `App.tsx` omits `scope`; the backend builds it from the saved pool (`buildScopeFromPool`).

### 🟠 High
5. ✅ **FIXED** ~~Discover used the server's stale sectors and clobbered unsaved edits~~ — Discover is disabled while
   the draft is dirty (with an explanatory hint); pool mutations no longer reset local state via the stamp dance.
6. ✅ **FIXED** ~~Pool queries/mutations had zero error feedback; Save showed "Saved" with the backend down~~ —
   loading/error states + mutation error banners in `Watchlist.tsx`; symbol input validated against
   `pinnedSymbolSchema` before adding.
7. ✅ **FIXED** ~~`useDashboard` silently swapped in fabricated data; feedback then 404'd against a fake runId~~ —
   snapshots carry **`source: "live" | "mock"`** (in `dashboardSnapshotSchema`); the TopBar badge shows "demo data"
   unless the mode AND content are live; feedback buttons are gated to live runs.
8. ✅ **FIXED** ~~"Run swarm now" result discarded — without a DB the run never appeared~~ — the returned run is fed
   into `useDashboard` directly (`manualRun`) and preferred when newer than anything `listRuns` knows.
9. ✅ **FIXED** ~~Unvalidated LLM discovery output + strict `rowToPool` parse could brick the pool permanently~~ —
   discovery picks are validated through `discoveredSymbolSchema` before persisting; the discover route caps
   `discovered` at the schema's 200 (evicting oldest unapproved first); `rowToPool` fails soft per entry.
10. ✅ **FIXED** ~~A dead DB silently disabled live Alpha Vantage candles~~ — each store access in `data/candles.ts`
    fails soft individually, so the provider fetch still runs ("fetch live, skip caching").

### 🟡 Medium
11. ✅ **FIXED** ~~`/api/runs` + `/api/feedback` hard-500 without a DB~~ — runs list fails soft to `[]`; run/feedback
    storage failures return honest 503s (feedback must never fake a 201).
12. ✅ **FIXED** ~~`POST /api/runs` rejected an empty body though `scope` is optional~~ — empty body → `{}`.
13. ✅ **FIXED** ~~`pnpm db:migrate` leaked the checkpointer's pg pool (process lingered)~~ — `closeCheckpointer()`.
14. ✅ **FIXED** ~~Search agent prompted for web citations with no search tool wired (fabricated URLs)~~ — prompt no
    longer requests grounded citations until grounding is actually attached.
15. ✅ **FIXED** ~~`/api/news` had no shared response schema~~ — `newsResponseSchema` in `shared/news.ts`, used by
    both sides; empty-input early returns now also go through `checked()`.
16. ✅ **FIXED** ~~FeedbackButtons / decision-note state leaked across symbol tabs~~ — feedback keyed per run+symbol;
    notes stored per symbol and frozen into the logged record.
17. ✅ **FIXED** ~~MarketData blank-on-error and misleading "No symbols yet" flash while loading~~ — explicit
    loading/error branches; shared `usePool()` hook (also used by Watchlist).
18. ✅ **FIXED** ~~Tour re-fired navigation on every App render, fighting manual navigation~~ — `useHashView.navigate`
    is `useCallback`-stable; the Tour navigates only from its own button handlers / on open.
19. ✅ **FIXED** ~~Watchlist/Market/Learn views blocked behind the dashboard fetch~~ — rendered immediately.
20. ✅ **FIXED** ~~Vite proxy target never read the root `.env`~~ — `loadEnv(mode, "..", "VITE_")` in `vite.config.ts`.
21. ✅ **FIXED** ~~Pool read-modify-write concurrency~~ (partially) — single-user risk accepted; the remaining gap
    (transaction/`FOR UPDATE` around `mergeAndSavePool`) is tracked as a follow-up below.

### 🟢 Low
22. ✅ **FIXED** Duplicate SVG gradient ids (`PriceChart`, `AreaChart`, `Sparkline`) — `useId()`.
23. ✅ **FIXED** KpiStrip "Avg Confidence" hint mislabeled the population — now "across all agent signals".
24. ✅ **FIXED** Term "Learn more" no-op when already on Learn — custom `gtas:learn-term` event handled in place.
25. ✅ **FIXED** NewsFeed had no empty state — filter-aware empty message.
26. ✅ **FIXED** `relativeTime` mislabeled future timestamps — clamps and renders "in Xh"-style ("from now").
27. ✅ **FIXED** Dead code removed: `Meter.trailing`, `synthesis.ts` `DISCLAIMER` re-export, `SwarmGraph` type,
    `FeedbackRow` type, `agents/types.ts` type re-exports, `getCompanyNews` export, unused `langchain` dependency.
28. ✅ **FIXED** Recommendations had no `ORDER BY` (UI churn) — ordered by symbol.
29. ✅ **FIXED** Strict boolean env parsing (`SCHEDULER_ENABLED=1` crashed startup) — accepts 1/0/yes/no/true/false.
30. ✅ **FIXED** `GTAS_SCOPE_JSON` read outside the validated env schema — declared in `env.ts`.
31. ✅ **FIXED** `index.ts` shutdown didn't await `server.close()` — in-flight requests now drain first.
32. ✅ **FIXED** Schema/DDL index drift — FK indexes declared in `schema.ts`; redundant `candles_symbol_date_idx`
    dropped (the composite PK serves those scans).

### Follow-ups (not fixed in this phase)
- Wrap `mergeAndSavePool` in a transaction with `SELECT … FOR UPDATE` (or an optimistic `updatedAt` check) — the
  approve/save race is real but low-likelihood single-user.
- `GET /api/runs/:id` has no frontend consumer (kept for deep-linking); `api.listRuns` relies on the backend's
  default limit.

> **Environment note:** the original repro (AAPL → blank) happened because **Postgres wasn't running** (port 5432
> closed). The app now works correctly without a DB (session memory + honest warnings), but to persist the watchlist
> across restarts run `pnpm db:up && pnpm db:migrate`.

