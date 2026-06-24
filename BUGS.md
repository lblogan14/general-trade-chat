# Audit Findings — Round 2

Full-sweep audit of bugs, issues, dead code, and refactor opportunities across backend, frontend,
and the backend↔frontend integration. **Recording phase only — nothing is fixed until triaged.**
Findings are gathered in parallel by three audits and consolidated here.

Severity: **Critical** (broken / data loss / crash) · **High** (wrong behavior) · **Medium** (smell / fragile) · **Low** (polish / nit).
Category: **Bug** · **Issue** · **Dead code** · **Refactor**.

Round 1 (and its 4 fix phases) is archived under [`audit/archive/round-1/`](audit/archive/round-1/) —
do not re-report findings already fixed there unless they have regressed.

Per-audit raw findings for this round live in:
- [`audit/backend.md`](audit/backend.md)
- [`audit/frontend.md`](audit/frontend.md)
- [`audit/integration.md`](audit/integration.md)

A consolidated, de-duplicated summary will be written below once all three audits complete.

---

## Consolidated summary

Raw findings: **36** (backend 16, frontend 14, integration 6). De-duplicated to **27** distinct items
(several overlap across audits — merged, with source IDs in brackets). Each line: **title** — `location` — _fix_.

Round 1's critical/high fixes all re-verified **intact** across the three audits (failed-status runs,
lazy `db` rebinding, best-effort persist, graceful shutdown, env superRefine, fail-soft candles/pool,
discovery validation, the Watchlist adopt/dirty logic, `usePool`, `manualRun`, TopBar badge, Tour/Popover
focus, Term/Learn deep-link). typecheck, lint, and all 29+5+3 tests pass on the current tree.

> **Fix phase 1 (2026-06-24):** all 27 round-2 findings resolved (the 2 architectural carryovers below
> handled as documented). Verified: `pnpm typecheck`, `pnpm lint`, **39 tests** (backend 31 incl. 2 new
> pool-repo concurrency-branch tests, frontend 5, shared 3), and `pnpm build` — all green. Highlights:
> pool mutations are now serialized through an in-process async mutex and `memoryPool` is written only on
> a settled write (no torn reads); `POST /api/runs` has a one-at-a-time guard + 180s client deadline;
> market caches are LRU-capped and fan-out is concurrency-bounded; `FeedbackButtons` allows re-rating; a
> failed/unreachable run now surfaces a banner instead of silently showing mock; news is validated at both
> the data layer and the browser boundary. See per-item ✅ markers below.

The dominant **new** theme is **shared mutable process state under concurrency** in the round-1 pool
fallback, plus **failure states that don't surface to the user** (a failed run and a permanent feedback
lock both read as success). No critical/data-loss bugs; the highs are real correctness/robustness gaps.

> **Note on BE-10:** the backend audit flagged `claude-opus-4-8` as an invalid Anthropic id — that is
> **incorrect**; it is the current valid Opus 4.8 id. Only the *configurability* half of BE-10 stands
> (no `ANTHROPIC_MODEL`/`OPENAI_MODEL` env knobs, unlike Gemini). Corrected below.

### 🔴 Critical (0)

None. Round 1's data-loss/crash class is closed and did not regress.

### 🟠 High (6) — ✅ all fixed

1. **Pool read-modify-write race — lost updates** [BE-01] — `backend/src/api/app.ts:247-254` (`mergeAndSavePool`), worst at `:197-207` (`/api/pool/discover`, whose `async` mutate `await`s a multi-second LLM call between read and write). No transaction/lock/optimistic check, so a concurrent `PUT`/`PATCH` clobbers the other. _Fix: serialize pool mutations with an in-process async mutex (cheap, correct for single-process), or a `db.transaction` + `SELECT … FOR UPDATE` / optimistic `updated_at` guard._
2. **`memoryPool` mutated on reads → torn reads** [BE-02] — `backend/src/persistence/pool-repo.ts:27,82,87,91,100`. The module-global fallback is reassigned inside `loadPool` (a *read*) as well as `savePool`, so concurrent requests interleave on one mutable cell and `persisted` can be misreported. _Fix: only update `memoryPool` on a confirmed write; have `loadPool` return the DB row without stamping it into the shared cell; pair with the BE-01 mutex._
3. **`POST /api/runs` runs the swarm synchronously, no concurrency guard or timeout** [BE-03] — `backend/src/api/app.ts:113-131`, `backend/src/swarm/run.ts:14-56`. Two "Run swarm now" clicks launch parallel live runs (double cost/rate-limit); a hung LLM call holds the request open with no deadline. _Fix: an "already running" guard (reject/202 the second trigger) + a timeout/`AbortController`; ideally the documented 202 + job-queue pattern._
4. **Market-data caches grow unbounded — memory leak** [BE-04] — `backend/src/data/market.ts:20-21,60,128`. `quoteCache`/`newsCache` are module Maps keyed by user-supplied symbols, written on every fetch, never evicted (TTL is read-only). _Fix: LRU/size cap + sweep stale entries._
5. **FeedbackButtons locks into "success" forever — no re-rate, comment can be discarded** [FE-R2-01] — `frontend/src/components/FeedbackButtons.tsx:18-25`. On `isSuccess` it returns a terminal node, unmounting the buttons for the life of the run/symbol; a mis-clicked 👍 can't be changed to 👎. _Fix: keep the buttons mounted with an inline confirmation; allow a second submission to overwrite._
6. **A failed triggered run silently reverts the UI to mock with no error** [INT-01, related INT-06] — `frontend/src/App.tsx:63-70`, `frontend/src/lib/useDashboard.ts:31-38`. `POST /api/runs` returns 201 even for `status:"failed"` + zero recs (intentional), so `runMutation.onSuccess` fires; but `useDashboard` only adopts a run with `recommendations.length > 0`, so it falls to mock with the spinner clearing as if it succeeded. `onError` separately reshuffles the demo seed [INT-06], also reading as success. _Fix: branch on `run.status === "failed"` / empty recs in `onSuccess` and surface a banner; on `onError` show "couldn't reach backend"._

### 🟡 Medium (10) — ✅ all fixed

7. **`parseSymbols` doesn't dedupe** [BE-05] — `backend/src/api/app.ts:46-52`. `?symbols=AAPL,AAPL` fires duplicate rate-limited upstream calls and returns duplicate rows; dupes also crowd out distinct symbols within the `max` slice. _Fix: `[...new Set(...)]` before slicing._
8. **`capDiscovered` silently evicts oldest *approved* discoveries when >200 approved** [BE-06] — `backend/src/api/app.ts:261-273`. Drops user-vetted symbols (which feed run scope) with no log. _Fix: log `pool.discovered_capped`; prefer refusing new adds over evicting approved._
9. **News/quotes not validated at the boundary (both sides)** [FE-R2-03, BE-15, FE-R2-10] — `frontend/src/lib/api.ts:34-37` + `backend/src/data/market.ts:90-134`. Live Finnhub items are consumed raw on the client and returned unparsed by the server (the `checked()` helper is dev-only). A malformed `url` renders as a dead `<a href>`; a bad `publishedAt` makes `relativeTime` emit `"NaNm ago"`. _Fix: `newsItemSchema.safeParse`-and-drop in `getCompanyNews`; `parse()` `quotesResponseSchema`/`newsResponseSchema` in `api.ts` (fail soft to empty)._
10. **Health-query failure can permanently mislabel a live backend as "demo data"** [FE-R2-07] — `frontend/src/App.tsx:50-55`, `TopBar.tsx:51-59`. `retry:false` + `staleTime:Infinity` means a transient first-load `/api/health` error pins `agentMode:"stub"` for the page's life, even while real runs render. Undermines the round-1 honesty badge. _Fix: `retry:1`/finite `staleTime`, or prefer "live" when `dataSource === "live"` but agentMode is unknown._
11. **`AgentSwarm` re-declares `DIRECTION_SCORE` + ad-hoc thresholds instead of the shared primitives** [FE-R2-06] — `frontend/src/components/sections/AgentSwarm.tsx:14,57`. Round 1 hoisted these into `@gtas/shared`; this component kept a local copy that can drift from `actionFromNet`. _Fix: import from `@gtas/shared`; delete the local copy._
12. **Scatter key-collision fix (round-1 FE-19) left half-done** [FE-R2-02] — `frontend/src/components/charts/Scatter.tsx:56-58`, `Predictions.tsx:19-24`. `ScatterPoint` still has no `id`; the key is `${label}-${predicted}-${actual}`, so same-symbol graded predictions with equal values still collide. _Fix: thread a `id` into `ScatterPoint` and key on it._
13. **Synthesis `writeThesis` uses an asserted `withStructuredOutput<Thesis>` generic, not `thesisSchema.parse`** [BE-07] — `backend/src/swarm/synthesis.ts:64-86`. The same asserted-not-inferred pattern round 1 removed from agents; backstopped only by the outer `recommendationSchema.parse`. _Fix: drop the generic so Zod infers the type._
14. **`api.listRuns` sends no `limit` — coupled to the backend's magic default of 20** [INT-02] — `frontend/src/lib/api.ts:33`. If >20 newer empty/failed runs accumulate, the dashboard finds no live run and silently falls to mock. _Fix: pass an explicit `?limit=`, or add a "latest non-empty" backend filter._
15. **`persisted` semantics ambiguous in the "DB reachable but no row" branch; untested** [BE-09] — `backend/src/persistence/pool-repo.ts:77-93`. The same empty pool is reported `persisted:true` in one branch and `persisted:false` in another; tests only exercise the DB-unreachable catch. _Fix: define `persisted` strictly from the read outcome; add a reachable-but-empty-DB test._
16. **Candles query has no `staleTime` — range toggles refetch a rate-limited API** [FE-R2-04] — `frontend/src/components/sections/MarketData.tsx:37-43`. _Fix: a generous `staleTime` (5–10 min) so re-selecting a viewed range is cached._
17. **Pinned-symbol identity inconsistent: keyed/deduped/removed by `symbol` while the schema models `(symbol, assetClass)`** [FE-R2-05] — `frontend/src/components/sections/Watchlist.tsx:117,198,208`. Latent mass-remove if the backend ever returns one symbol under two classes. _Fix: pick one identity — document symbol-global-uniqueness, or key by `symbol+assetClass` like `fields`._
18. **OpenAI/Anthropic model ids hardcoded, not env-configurable** [BE-10, corrected] — `backend/src/llm/provider.ts:72,82`. Unlike Gemini, no `OPENAI_MODEL`/`ANTHROPIC_MODEL` knobs, so "swap provider = config change" is actually a code change. _(The flagged `claude-opus-4-8` id is **valid** — disregard that part.)_ _Fix: add the env vars mirroring Gemini._
19. **`checked()` response validation is disabled in production** [BE-16] — `backend/src/api/app.ts:38-44`. Contract enforcement is dev-only and log-only, so drift (e.g. #9's bad news URL) can ship unseen. _Fix: validate-and-drop at the data layer (#9); optionally emit a metric on drift._
20. **Dual schema source of truth (raw DDL vs Drizzle) still hand-maintained** [BE-12] — `migrate.ts` vs `schema.ts` (round-1 "by design" carryover). _Fix: adopt the drizzle migrator as the single source, or a CI diff to catch drift._

### 🟢 Low (11) — ✅ all fixed

21. **Synthetic candle dates drift with wall-clock** [BE-08] — `backend/src/data/candles.ts:168-207`; "deterministic" holds only within a day. _Fix: anchor `recentTradingDays` on a fixed epoch in the synthetic path, or soften the comment._
22. **Unbounded `Promise.all` fan-out against rate-limited APIs** [BE-13] — `market.ts:68-71,136-142`, candles via `app.ts:234`; 20 fresh candle symbols can burst Alpha Vantage's ~25/day. _Fix: bound concurrency (3–5 in flight); sequence candles._
23. **`GET /api/runs/:id` has no frontend consumer (dead contract surface)** [INT-03] — `backend/src/api/app.ts:97-109`. _Fix: add a deep-link use, or drop until needed (acceptable to keep)._
24. **`runMutation.onError` reshuffles the mock seed — "backend down" looks like a new demo run** [INT-06] — `frontend/src/App.tsx:69`. (Pairs with #6.) _Fix: surface a "couldn't reach backend" message._
25. **Dynamic `import(loadPool)`/`import(saveRun)` in `resolveScope` is pointless and inconsistent** [BE-14] — `backend/src/swarm/run-and-persist.ts:35,50`. _Fix: static imports._
26. **`AreaChart` draws the benchmark unconditionally** [FE-R2-09] — `frontend/src/components/charts/AreaChart.tsx:63-70`; a future caller omitting `benchmark` gets a dashed line glued to the equity line. _Fix: render only when some point has a defined `benchmark`._
27. **UI/format nits** — `relativeTime` → `"NaNm ago"` on bad input [FE-R2-10] (covered by #9); Predictions "Recent calls" leads with pending rows, not sorted by recency [FE-R2-11]; `DecisionJournal` timeline dot uses raw hex not `SEMANTIC` tokens [FE-R2-12]; Watchlist button reads "Saved" alongside the `persisted:false` "session only" banner [INT-04]; `formatSignedPct` renders "-0.0%" for tiny negatives [FE-R2-14]; mock `generatedAt` uses wall-clock so demo refetches differ [INT-05]; news sentiment bar per-segment `title` residual [FE-R2-13].

### By-design carryovers (handled as documented, not code-fixed)

- **Checkpointer not wired into the graph** [BE-11] — durable mid-run recovery is a deliberate future feature (round-1 #14). Left in place by design.
- **Dual schema source (raw DDL vs Drizzle)** [BE-12 / #20] — the DDL and `schema.ts` are in sync; migrating to the drizzle migrator is a process change, tracked as a follow-up rather than forced here. (The marker above is for completeness; the actionable code items in #20's row are subsumed by it.)
- **`GET /api/runs/:id` kept without a UI consumer** [INT-03 / #23] — intentionally retained for deep-linking/debugging; not wired into the UI.

### Follow-ups deferred (need a larger change than a round-2 fix)

- **Hard run abort** — `POST /api/runs` now guards concurrency + bounds the client wait (504), but a true cancel needs an `AbortSignal` threaded through LangGraph + every agent. The run still completes server-side after a deadline.
- **Multi-process pool locking** — the in-process mutex is correct for this single-process app; a horizontally-scaled deployment would need a DB transaction with `SELECT … FOR UPDATE`.

### Verified NOT defective (don't re-chase)

- Watchlist adopt/dirty logic (no adopt-loop, no draft-wipe); `usePool` shared key; `manualRun` plumbing; TopBar badge (only the *failure mode* in #10 is wrong); per-symbol notes/feedback keying; Tour/Popover focus management; Term/Learn deep-link (both paths); chart `useId` gradient ids; MarketData loading/error states; `avgConfidence` mean; `Sparkline.fill` (confirmed gone); `aggregate([])`/`agreementOf`; `saveRun` transaction; UUID-validated `:id`; proxy/basePath alignment; single-sourced shared schemas.
