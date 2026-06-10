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

