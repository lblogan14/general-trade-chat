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

> **Fix phase 1 (2026-06-04):** **29 fixed + verified** (struck through, ✅), **3 partial** (◐), **10 deferred** (⬜).
> This pass also wired the dashboard to **real live Gemini data** (recommendations/agent reasoning are now real;
> feedback persists against real runs). Verified: typecheck, lint, 18 tests, build, and a live end-to-end browser +
> API run (fresh NVDA live run succeeded, feedback 201, zero console errors). Deferred = the accessibility batch
> (#5 #6 #7) + minor polish (#22 #25 #26 #27 #34) + real **price-based** P&L (paper portfolio is still simulated).

### 🔴 Critical (3)

1. ✅ **FIXED** ~~Feedback silently fails yet the UI says "recorded"~~ [INT-01, FE-03] — `FeedbackButtons` now calls `api.sendFeedback` without swallowing errors (surfaces `isError`, success only on 201); the dashboard uses a real persisted `runId`, and the backend returns 404 (not 500) for unknown runIds. Verified live: 201 + no console error.
2. ✅ **FIXED** ~~Run is always `status: "completed"`, even when every symbol fails~~ [BE-01] — `swarm/run.ts` now collects per-symbol errors and returns `status: "failed"` + `error` when zero recommendations are produced.
3. ✅ **FIXED** ~~`db` is bound to a dead pool after `closePool()`~~ [BE-02] — `persistence/db.ts` is now lazy via `getDb()` and rebinds the Drizzle client to a fresh pool after `closePool()`.

### 🟠 High (10)

4. ◐ **PARTIAL** **Dashboard wiring gap** [INT-02, INT-03, INT-06, FE-11] — **Done:** the dashboard now fetches real runs (`useDashboard`→`api.listRuns`) and shows **real live Gemini recommendations + agent reasoning**; "Run swarm now" calls `api.triggerRun` (real live run); dead client methods removed (`getRun` gone; `health/listRuns/triggerRun/sendFeedback` all used). **Remaining:** the **paper-trading layer** (positions/equity/P&L) is still a simulation seeded by the real run — real **price-based** P&L (Finnhub/Alpha Vantage) is the next increment. No dedicated `GET /api/dashboard` (uses `listRuns` instead).
5. ⬜ **DEFERRED** **No navigation below the `lg` breakpoint (no mobile nav)** [FE-04, INT-04] — _next phase (a11y/responsive batch)._
6. ⬜ **DEFERRED** **`Popover` has no focus management/trap/restore + block-in-`<span>` nesting** [FE-01, FE-05, FE-12] — _next phase (a11y batch); needs a portal + focus management refactor._
7. ⬜ **DEFERRED** **Tour dialog: not modal, no focus trap, no Escape, no focus restore** [FE-02] — _next phase (a11y batch)._
8. ✅ **FIXED** ~~`POST /api/runs` hard-requires Postgres and discards the run on DB failure~~ [BE-03] — `api/app.ts` now persists best-effort (try/catch) and returns the computed run regardless.
9. ✅ **FIXED** ~~Synthesis can never emit the `"short"` action~~ [BE-04] — removed `short` from `actionSchema` (this beginner system never recommends shorting; `short` stays a glossary concept).
10. ◐ **PARTIAL** **Response validation vs shared schemas** [BE-05, BE-17, INT-09] — **Done:** agents validate the assembled `AgentSignal` and synthesis validates the `Recommendation` against the shared schemas; frontend `api.health` now imports `HealthResponse`. **Remaining:** routes don't yet parse their full outbound payloads through `healthResponseSchema`/`listRunsResponseSchema` (still unused).
11. ✅ **FIXED** ~~`resolveScope()` throws on malformed `GTAS_SCOPE_JSON`~~ [BE-06] — `JSON.parse` is now wrapped in try/catch → falls back to `defaultScope`.
12. ✅ **FIXED** ~~No graceful shutdown — pool/server/cron never closed~~ [BE-07, BE-15, BE-21] — `index.ts` handles SIGINT/SIGTERM (stop cron, close server, drain pool); `run-once`/`migrate` close the pool in `.finally`.
13. ✅ **FIXED** ~~Structured-output not re-validated against the contract~~ [BE-08] — `agents/live.ts` and `synthesis.ts` now `parse()` the assembled objects against the shared schemas. Verified: a fresh live NVDA run passed validation (after loosening `evidence.observedAt`, which is an LLM-sourced approximate date, not a system timestamp).

### 🟡 Medium (15)

14. ⬜ **DEFERRED / by design** **Checkpointer not wired into the graph** [BE-09] — documented as intentional (swarm runs offline in stub mode); revisit when durable mid-run recovery is needed.
15. ✅ **FIXED** ~~`GET /api/runs?limit` unbounded / accepts ≤0~~ [BE-10] — clamped to `[1,100]`.
16. ✅ **FIXED** ~~No `runs(created_at)` index~~ [BE-11] — added in `schema.ts` + the migrate DDL (`runs_created_at_idx`). _Run `pnpm db:migrate` to apply to an existing DB._
17. ◐ **PARTIAL / documented** **Dual schema source (raw DDL vs Drizzle)** [BE-12] — kept in lockstep this pass (both got the new index); migrating to the drizzle migrator remains a follow-up.
18. ✅ **FIXED** ~~CORS breaks silently if `CORS_ORIGINS` is empty~~ [BE-13] — env now `.refine`s a non-empty origin list.
19. ✅ **FIXED** ~~Live mode can boot without a provider key~~ [BE-14] — env `superRefine` fails fast at startup when `AGENT_MODE=live` lacks the provider's key.
20. ✅ **FIXED** ~~`agentAgreement` thresholds mislabel a 2-1 split~~ [BE-16] — reworked in `shared/synthesis.ts`: opposing directions ⇒ "contested"; strict majority ⇒ "majority"; "split" now reachable.
21. ✅ **FIXED** ~~Mock prediction stats contradict the data~~ [FE-06] — stats are now derived from the generated predictions.
22. ⬜ **DEFERRED** **Term "Learn more →" jumps to `#learn`, not the specific term anchor** [FE-07, FE-20] — _next phase polish._
23. ✅ **FIXED** ~~Duplicated synthesis/aggregation logic~~ [FE-08] — hoisted into `@gtas/shared` (`synthesis.ts`); backend, mock, and `AgentSwarm` import the single source.
24. ✅ **FIXED** ~~`useDashboard` 550ms artificial delay~~ [FE-09] — removed.
25. ⬜ **DEFERRED** **`relativeTime` uses `Date.now()` at render** [FE-10] — _next phase polish (thread a shared "now")._
26. ⬜ **DEFERRED** **News sentiment bar color-only** [FE-13] — mitigated by the text legend below it; per-segment `aria-label` is _next phase polish._
27. ⬜ **DEFERRED** **`VITE_API_BASE_URL` inert in browser (dev relies on proxy)** [INT-07] — needs a `frontend/.env` or `envDir` + docs; _next phase._
28. ◐ **PARTIAL** **`GET /api/dashboard` referenced but absent** [INT-05] — comment corrected and wiring now uses `api.listRuns` (real data); a dedicated composite endpoint is optional/follow-up.

### 🟢 Low (14)

29. ✅ **FIXED** ~~Dead prop `Sparkline.fill`~~ [FE-14] — removed.
30. ✅ **FIXED** ~~Dead prop `AreaChart.showBenchmark`~~ [FE-15] — removed (benchmark always drawn).
31. ✅ **FIXED** ~~Dead `formatCurrency` `cents` path~~ [FE-16] — removed.
32. ✅ **FIXED** ~~`SEMANTIC.flat` unused~~ [FE-17] — removed.
33. ✅ **FIXED** ~~`agreementLabel` test-only~~ [FE-18] — now used in `TodayRecommendation`.
34. ⬜ **DEFERRED** **`Donut` key can collide on duplicate data** [FE-19] — `Scatter` key already made composite; `Donut` keys by unique symbol (acceptable) — _minor polish._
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

### Remaining for next phase
1. **Accessibility batch** — `Popover` portal + focus management/restore (#6), modal `Tour` (#7), and **mobile navigation** (#5). These share the same portal/focus work and are the highest-value remaining items.
2. **Real price-based P&L** — fetch quotes/candles (Finnhub/Alpha Vantage keys are configured) so the paper-trading portfolio (positions, equity, win rate) reflects real prices instead of a simulation (completes #4).
3. **Polish** — Learn "Learn more" → term anchor + highlight (#22), shared "now" for `relativeTime` (#25), sentiment-bar per-segment labels (#26), `VITE_API_BASE_URL`/`envDir` + docs (#27), `Donut` key (#34), full route response-schema validation (#10), drizzle migrator as single schema source (#17).

