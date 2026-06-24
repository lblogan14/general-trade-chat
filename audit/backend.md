# Backend Audit — Round 2

Round 2 re-audit of `backend/src/**` after the large round-1 fix batch (recorded in
`audit/archive/round-1/`). Round-1 fixes verify clean: `pnpm --filter @gtas/backend run typecheck`
passes, all 29 backend tests pass, and `pnpm lint` is clean. The remaining issues are subtler than
round 1: the dominant theme is **shared mutable process state under concurrency** — the new
in-memory `memoryPool` singleton plus the read-modify-write `mergeAndSavePool` create real
lost-update / torn-read races (worst on the `/api/pool/discover` path, which holds a stale snapshot
across a multi-second LLM call), and the two market-data caches grow without bound. A second theme
is **synchronous, unbounded, unguarded work on the request path** (`POST /api/runs` runs the whole
swarm inline with no concurrency guard or timeout). The rest are correctness edge cases (duplicate
symbols, `capDiscovered` silently evicting approved picks, synthetic-series date drift), one
remaining contract-validation gap in synthesis, and confirmed by-design carryovers (checkpointer).

**Count by severity:** Critical 0 · High 4 · Medium 7 · Low 5 (total 16)

---

### BE-01 — High Bug `mergeAndSavePool` read-modify-write race; the discover path holds a stale pool across a multi-second LLM call

- **Location:** `backend/src/api/app.ts:247-254` (`mergeAndSavePool`), `:197-207` (`POST /api/pool/discover`); `backend/src/persistence/pool-repo.ts:27,77-129` (`memoryPool`)
- **What:** Every pool mutation route funnels through:

  ```ts
  async function mergeAndSavePool(mutate) {
    const { pool: current } = await loadPool();              // read
    const next = { ...(await mutate(current)), updatedAt: new Date().toISOString() }; // modify
    const persisted = await savePool(next);                  // write
    return { ...next, persisted };
  }
  ```

  There is no transaction, no `SELECT … FOR UPDATE`, and no optimistic `updatedAt` check, so two
  overlapping mutations (e.g. a `PUT /api/pool` editing `pinned` and a `PATCH /api/pool/discovered`
  approving a ticker) both read the same `current`, and the second `savePool` clobbers the first —
  a classic lost update. The `discover` route is the worst case: its `mutate` is `async` and
  `await`s `discoverSymbols(...)` (an LLM call in live mode, multiple seconds), so the window
  between read and write is huge; any concurrent pool edit during that window is silently lost when
  discover writes back its stale-plus-fresh snapshot. Round 1 explicitly logged this as an
  unfixed follow-up but it is still live code.
- **Impact:** Silent watchlist corruption / lost edits under any concurrency (multiple browser
  tabs, a retry, or the scheduler's pool read racing an API write). The in-memory fallback makes it
  worse: `savePool` unconditionally assigns `memoryPool = pool` (line 100) before the DB write, so
  even a *failed* DB write leaves the last writer's full snapshot as the session source of truth.
- **Fix:** Serialize pool mutations. Minimal: an in-process async mutex/promise-chain around
  `mergeAndSavePool` (cheap, correct for this single-process app). Durable: wrap the read-modify-write
  in a `db.transaction` with `SELECT … FOR UPDATE` on the pool row, or add an optimistic
  `WHERE updated_at = $expected` guard and retry on miss. At minimum, narrow the discover window by
  computing `discoverSymbols` first and merging against a freshly re-read pool inside the critical
  section.

### BE-02 — High Bug `memoryPool` is a shared mutable singleton mutated on every read and write — torn reads across requests

- **Location:** `backend/src/persistence/pool-repo.ts:27,82,87,91,100`
- **What:** `let memoryPool: Pool | null` is module-global and is reassigned inside `loadPool` (lines
  82, 87, 91) *and* `savePool` (line 100). `loadPool` mutates shared state on a **read**: a
  successful DB read overwrites `memoryPool` with the DB row. Because Node interleaves at every
  `await`, a `GET /api/pool` that succeeds against the DB can overwrite `memoryPool` in the middle of
  a concurrent `mergeAndSavePool` that already captured `current` and is about to write — the two
  requests interleave on the same mutable cell. The "read-your-writes" guarantee the fallback exists
  to provide is only sound for strictly serialized requests.
- **Impact:** Under concurrent requests the session fallback can serve a pool that is neither the
  last write nor the DB state (a torn read), and `persisted` can be reported incorrectly relative to
  the value actually returned. Combined with BE-01 this is the structural weak point of the whole
  pool feature.
- **Fix:** Treat the memory fallback as a value, not a mutable scratchpad: only update `memoryPool`
  on a confirmed write (`savePool`), and have `loadPool` return the DB row *without* stamping it into
  `memoryPool` (or do so only when there is no pending unsaved edit). Pair with the BE-01 mutex so all
  reads/writes of `memoryPool` are serialized.

### BE-03 — High Issue `POST /api/runs` executes the entire swarm synchronously with no concurrency guard or timeout

- **Location:** `backend/src/api/app.ts:113-131`; `backend/src/swarm/run.ts:14-56`
- **What:** The route runs `runSwarm(scope)` inline and only returns once every symbol's graph
  invocation (three agents + synthesis each) has completed. In live mode that is many LLM calls,
  sequentially per symbol (`run.ts:23` loops symbols, no parallelism), with **no timeout/abort and
  no guard against concurrent triggers**. The scheduler has an overlap guard (`scheduler.ts:20-32`)
  but this hot route does not — two clicks of "Run swarm now" (or a retry) launch two full live runs
  in parallel, doubling cost and provider load, and an LLM hang holds the HTTP request open
  indefinitely. The code comment admits a job queue is the right design but none is wired.
- **Impact:** A live trigger can block for minutes; concurrent triggers run unbounded parallel runs
  (cost/rate-limit blowups); a stuck provider call leaks an open request with no deadline.
- **Fix:** Add an "already running" guard (reject or 202 a second concurrent trigger), wrap the run
  in a timeout/`AbortController`, and/or move to the documented 202 + job-queue pattern returning a
  run id to poll. At minimum, gate concurrency so only one live run executes at a time.

### BE-04 — High Bug Market-data caches (`quoteCache`, `newsCache`) grow without bound — process memory leak

- **Location:** `backend/src/data/market.ts:20-21,60,128`
- **What:** `quoteCache` and `newsCache` are module-level `Map`s keyed by symbol, written on every
  successful fetch (`quoteCache.set` line 60, `newsCache.set` line 128) and never evicted — entries
  only expire *logically* (TTL check on read) but are never deleted. Symbols come from arbitrary,
  user-controlled query strings (`/api/quotes?symbols=…`, capped at 20/10 per request but unbounded
  in distinct values over time), and `toFinnhubSymbol`/raw symbols are used directly as keys.
- **Impact:** In a long-lived live deployment the maps accumulate one entry per distinct symbol ever
  requested — slow unbounded memory growth, and stale entries linger forever (only overwritten if the
  same symbol is fetched again). Not a crash, but a real leak and a (mild) amplification vector.
- **Fix:** Cap the caches (LRU or size limit) and/or sweep expired entries; alternatively key only
  known/pooled symbols. Even a simple "delete on stale read + max-size eviction" closes it.

### BE-05 — Medium Bug `parseSymbols` does not de-duplicate — `/api/quotes?symbols=AAPL,AAPL` returns duplicate quotes; `/api/candles` returns duplicate series

- **Location:** `backend/src/api/app.ts:46-52` (`parseSymbols`), used at `:135,142,231`
- **What:** `parseSymbols` splits, trims, upper-cases, filters empties, and slices to `max` — but
  never dedupes. `getQuotes`/`getNewsForSymbols`/`getCandleSeries` are then called once per
  duplicate, so `?symbols=AAPL,AAPL,AAPL` issues three identical upstream calls (wasting the
  rate-limited Finnhub/Alpha Vantage quota) and returns three identical entries. For candles the
  response then contains duplicate `symbol` series, which the frontend keys on.
- **Impact:** Wasted rate-limited API calls and duplicate response rows from trivially malformed
  input; the `max` slice is applied to the *raw* list, so duplicates also crowd out distinct symbols
  (e.g. `AAPL,AAPL,…` ×20 yields one real symbol).
- **Fix:** Dedupe in `parseSymbols` (`[...new Set(...)]`) before slicing to `max`.

### BE-06 — Medium Bug `capDiscovered` silently evicts the oldest *approved* discoveries when >200 are approved

- **Location:** `backend/src/api/app.ts:261-273`
- **What:** `capDiscovered` first drops oldest unapproved entries to fit the 200 cap, then if still
  over (more than 200 *approved*) does `kept.slice(-max)` — which silently discards the oldest
  approved discoveries. Approved discoveries feed `buildScopeFromPool` (they become run scope), so
  this drops symbols the user explicitly vetted, with only the inline comment as warning and no log.
- **Impact:** A power user who approves >200 discoveries loses the oldest approvals from the run
  universe with no signal. Low likelihood, but it is exactly the data (`approved`) the round-1 fix
  set out to protect, and it fails silently.
- **Fix:** When the over-cap is due to approved entries, log a `pool.discovered_capped` warning (and
  prefer evicting by `discoveredAt`, or refuse to add new discoveries rather than evict approved
  ones). Surfacing it lets the UI explain the cap.

### BE-07 — Medium Bug Synthesis `writeThesis` keeps the asserted `withStructuredOutput<Thesis>` generic and its result is not validated against `thesisSchema`

- **Location:** `backend/src/swarm/synthesis.ts:64-86`
- **What:** Round-1 fixed the *agent* path (`live.ts:34` now `agentSignalSchema.parse(...)`), but
  the synthesis path still uses the asserted generic form `model.withStructuredOutput<Thesis>(
  thesisSchema, …)` and `return result;` (line 85) without parsing against `thesisSchema`. The final
  `recommendationSchema.parse(...)` in `synthesize` (line 35) does transitively validate
  `summary`/`keyDrivers`/`risks`, so this is not a contract hole — but the explicit `<Thesis>`
  generic is the same asserted-not-inferred pattern round 1 removed elsewhere (BE-08), and `risks`
  could in principle be returned with >6 entries by the model and only be caught at the outer parse
  (which then throws and fails the whole symbol rather than the model retrying at the structured
  layer).
- **Impact:** Inconsistent with the round-1 convention; a contract drift between `thesisSchema` and
  `Thesis` would not be caught at the structured-output boundary. Mostly a robustness/consistency
  smell since the outer parse backstops it.
- **Fix:** Drop the explicit generic — `model.withStructuredOutput(thesisSchema, …)` — and let Zod
  infer the type so schema and type can't diverge (matching `discover.ts:81` and the round-1 agent fix).

### BE-08 — Medium Bug Synthetic candle series dates drift with wall-clock; "deterministic" claim holds only within a single day

- **Location:** `backend/src/data/candles.ts:168-207` (`recentTradingDays` uses `new Date()`)
- **What:** `synthSeries` is seeded deterministically for OHLCV *values*, but `recentTradingDays`
  anchors on `new Date()` (today). So the `date` field of every synthetic candle shifts each day, and
  the series silently includes "future"/partial days relative to any real data. The doc comment and
  the candles test (`candles.test.ts:15-19`, two calls in the same run) assert determinism, which
  only holds within a single process/day — across days the same symbol yields different dates.
- **Impact:** The "deterministic synthetic stand-in" contract is time-dependent; snapshot tests or
  caches keyed on the synthetic series would be non-deterministic across days, and the offline
  fallback can present dates ahead of the last real trading day.
- **Fix:** If true determinism is wanted, anchor `recentTradingDays` on a fixed epoch (or pass a
  reference date) in the synthetic path; otherwise soften the "deterministic" comment to
  "deterministic per day".

### BE-09 — Medium Issue `GET /api/pool` reports `persisted: true` for an epoch empty pool, but `loadPool` cannot reach that branch without a DB; the "no row, DB reachable" path is effectively untested and stamps memory on reads

- **Location:** `backend/src/persistence/pool-repo.ts:77-93`
- **What:** `loadPool` has three return points. With a reachable DB and a row, it stamps
  `memoryPool` and returns `persisted: true`. With a reachable DB and **no** row but a non-null
  `memoryPool`, it returns the memory copy with `persisted: false` (line 87) — meaning after the
  *first* successful save round-trips through the DB, a transient empty read would report
  `persisted:false` even though the DB is up. With a reachable DB and no row and no memory, it returns
  an epoch empty pool with `persisted: true` (line 88). This mix is subtle: the same "empty pool"
  is reported `persisted:true` (fresh, never saved) in one branch and `persisted:false` (DB up but
  empty after a memory write) in another, and the read mutates shared state (see BE-02).
- **Impact:** `persisted` semantics are ambiguous in the "DB reachable but row absent" case, which
  the test suite never exercises (tests run with the DB *unreachable*, hitting only the catch branch).
  A real deployment that loses then regains the pool row could flip the UI's "kept for this session
  only" warning on and off confusingly.
- **Fix:** Define `persisted` strictly as "this exact value is in the DB" and compute it from the read
  outcome only; don't reuse the memory copy under a DB-reachable read. Add a test that injects a
  reachable-but-empty DB (or a fake `getDb`) to cover the untested branches.

### BE-10 — Medium Issue Provider model ids are hardcoded for OpenAI/Anthropic and not configurable; one is a likely-invalid id

- **Location:** `backend/src/llm/provider.ts:72,82`
- **What:** Unlike Gemini (which reads `GEMINI_MODEL`/`GEMINI_FAST_MODEL` from env), the OpenAI path
  hardcodes `gpt-5`/`gpt-5-mini` and the Anthropic path hardcodes
  `claude-opus-4-8`/`claude-haiku-4-5-20251001`. There are no env knobs for these, and
  `claude-opus-4-8` is not a valid Anthropic model id (Anthropic ids are dated/suffixed, e.g.
  `claude-opus-4-...`), so an `LLM_PROVIDER=anthropic` deployment would fail at first call despite the
  startup key check passing.
- **Impact:** Switching to OpenAI/Anthropic ("a config change, not a code change" per the module doc)
  is actually a code change, and the Anthropic default would 404/400 at runtime.
- **Fix:** Add `OPENAI_MODEL`/`OPENAI_FAST_MODEL`/`ANTHROPIC_MODEL`/`ANTHROPIC_FAST_MODEL` env vars
  (mirroring Gemini) and verify the model ids against the provider's current catalog.

### BE-11 — Medium Dead code Checkpointer + `@langchain/langgraph-checkpoint-postgres` dependency exist for a feature never wired into the graph

- **Location:** `backend/src/persistence/checkpointer.ts`; `backend/src/swarm/graph.ts:45`; `backend/package.json:25`
- **What:** `getCheckpointer()`/`closeCheckpointer()` are only called from `migrate.ts:80-82` (to run
  `setup()` creating checkpoint tables) and are never passed to `workflow.compile()` (graph.ts:45
  compiles with no checkpointer). So the dependency and a migration step exist purely to create tables
  that are never written to at runtime. Round 1 marked this "by design" (future durable-recovery
  feature) — re-flagging only as a still-present dead-surface note, not a regression.
- **Impact:** Carries a Postgres-coupled dependency and a migration side effect for an inactive
  feature; mild surface-area / cold-start cost in `migrate`.
- **Fix:** Unchanged from round 1 — either wire the checkpointer (thread it into `buildSwarmGraph`
  with a `thread_id`) or drop the dependency + table setup until the feature lands.

### BE-12 — Medium Issue Dual schema source of truth (raw DDL vs Drizzle) still maintained by hand; `recommendations.created_at` has no index though it is selectable

- **Location:** `backend/src/persistence/migrate.ts:10-71` vs `backend/src/persistence/schema.ts`
- **What:** The raw-DDL bootstrap and `schema.ts` are still two independently hand-maintained schema
  definitions (round-1 "by design"). They are currently in sync, but `db:generate` (drizzle-kit) is
  also configured (`drizzle.config.ts`), so three potential sources exist. Separately, `listRuns`
  fetches recommendations via `inArray(runId)` + `ORDER BY symbol`, served by
  `recommendations_run_id_idx` — fine — but nothing orders/filters by `recommendations.created_at`,
  so that column's `defaultNow()` is write-only (no consumer reads or orders by it). Not a bug, just
  confirming the index set is appropriate.
- **Impact:** Ongoing hand-sync risk between DDL and ORM schema (the documented follow-up); no
  current data issue.
- **Fix:** Adopt the drizzle migrator as the single source (the migrate.ts comment already plans
  this); until then, a CI check that diffs generated SQL against the DDL would catch drift.

### BE-13 — Low Bug `getNewsForSymbols`/`getQuotes` fan out with unbounded `Promise.all` — no concurrency limit on rate-limited APIs

- **Location:** `backend/src/data/market.ts:68-71,136-142`; `backend/src/data/candles.ts` via `app.ts:234`
- **What:** `getQuotes` and `getNewsForSymbols` do `Promise.all(symbols.map(...))`, firing all
  symbol fetches simultaneously (up to 20 quotes / 10 news per request). `/api/candles` likewise
  `Promise.all`s all symbols (up to 20) against Alpha Vantage, whose free tier is ~25 requests/day —
  a single candles request for 20 fresh symbols could exhaust the daily quota in one burst and trip
  Finnhub's ~60/min limit.
- **Impact:** Burst traffic against tightly rate-limited free tiers; likely throttling/`Note`
  responses (which `fetchDaily` then treats as empty → synthetic fallback), so the feature quietly
  degrades under exactly the load it was meant to serve.
- **Fix:** Bound concurrency (a small pool, e.g. 3-5 in flight) for the fan-out, and/or sequence the
  candles fetch since its quota is the tightest.

### BE-14 — Low Issue `loadPool()` is imported dynamically in `resolveScope` but statically elsewhere — inconsistent and pointless here

- **Location:** `backend/src/swarm/run-and-persist.ts:35`
- **What:** `resolveScope` does `const { loadPool } = await import("../persistence/pool-repo.js")`
  while `app.ts:29` imports `loadPool` statically. The dynamic import buys nothing (pool-repo only
  pulls in `getDb`, which is already lazy and connects nothing at import) and obscures the dependency.
  `saveRun` is similarly dynamically imported at line 50 — there the laziness is harmless but equally
  unnecessary since `repositories.ts` → `db.ts` is import-safe.
- **Impact:** Inconsistent import style; the dynamic import suggests an import-time side effect that
  doesn't exist, and slightly complicates static analysis/bundling.
- **Fix:** Use a static `import { loadPool } from "../persistence/pool-repo.js"` (and likewise
  `saveRun`) unless there is a measured cold-start reason to defer them.

### BE-15 — Low Bug `getCompanyNews` validates neither URL validity nor sentiment bounds before returning; relies on dev-only `checked()`

- **Location:** `backend/src/data/market.ts:90-134`; `shared/src/news.ts:17-35` (`url: z.string().url()`)
- **What:** `getCompanyNews` builds `NewsItem`s from raw Finnhub fields, filtering only for truthy
  `headline`/`url`. The shared `newsItemSchema` requires `url` to be a valid URL and `sentimentScore`
  in [-1,1] (the latter is satisfied by the fixed ±0.5/0 mapping), but the items are never parsed
  against `newsItemSchema` before being returned. The only guard is `checked(newsResponseSchema, …)`
  in `app.ts:144`, which **only runs when `NODE_ENV !== "production"` and only logs** — in production
  a malformed Finnhub `url` would pass straight through to the client.
- **Impact:** A bad provider `url` reaches the frontend unvalidated in production (the frontend's
  `newsItemSchema` would then reject it, or render a broken link). Outbound contract is unenforced on
  the real wire path (the round-1 `checked()` helper is dev-only by design).
- **Fix:** Parse each assembled `NewsItem` through `newsItemSchema.safeParse` and drop invalid ones
  in `getCompanyNews` (same pattern as `discover.ts`), rather than relying on dev-only response
  logging.

### BE-16 — Low Issue `checked()` response validation is disabled in production, so the "contract enforcement" is observability-only and absent where it matters most

- **Location:** `backend/src/api/app.ts:38-44`
- **What:** `checked()` skips validation entirely when `env.NODE_ENV === "production"` and only
  `logger.warn`s on drift otherwise. This is a deliberate round-1 design ("never break a response"),
  but it means the shared response schemas are enforced only in dev/test and only as a log line —
  production responses are never checked, and even in dev a drift is non-fatal and easily missed in
  log noise.
- **Impact:** Contract drift can ship to production undetected (e.g. BE-15's invalid news URL). The
  guarantee that "the backend conforms to the shared schemas" is weaker than it appears.
- **Fix:** Keep responses non-breaking, but consider emitting a metric/alert (not just a log) on
  drift, and validating-and-dropping at the data layer (BE-15) so production payloads are clean even
  though the route-level check stays advisory.

---

## Verified OK / non-findings (don't re-chase)

- Round-1 critical fixes hold: `runSwarm` now sets `status:"failed"` on zero recs (`run.ts:40-49`);
  `db.ts` is lazy and rebinds after `closePool`; `POST /api/runs` persists best-effort and still
  returns the run; `actionSchema` no longer includes `short`; `resolveScope` wraps `JSON.parse`
  in try/catch; `index.ts` has SIGINT/SIGTERM graceful shutdown that drains in-flight requests then
  the pool; the scheduler returns its task handle and guards overlap; env `superRefine` fails fast in
  live mode without the provider key; boolean env parsing accepts 1/0/yes/no; `GET /api/runs?limit`
  is clamped to [1,100]; `runs_created_at_idx` exists in both schema and DDL; the candles store
  fails soft per access; discovery validates LLM picks through `discoveredSymbolSchema`.
- `live.ts` now parses the assembled signal through `agentSignalSchema` — the agent contract gap
  (round-1 BE-08) is closed.
- `saveRun` is a correct atomic transaction; `saveFeedback` guards the empty `.returning()` result;
  `getRun`/`feedback` return clean 404/503 (not 500) on unknown id / dead DB.
- `aggregate([])` → `hold`/`split` is intentional and tested; `agreementOf` now reaches all four
  labels correctly (opposing ⇒ contested, strict majority ⇒ majority, weaker ⇒ split).
- Stub `generatedAt`/`observedAt` are fixed epochs — stub determinism (round-1 BE-22) is closed.
- `upsertCandles` correctly uses `excluded.*` for the conflict update; inbound request validation
  (`triggerRunInputSchema`, `feedbackInputSchema`, `poolUpdateInputSchema`, `discoveredPatchSchema`)
  is solid; `:id` is UUID-validated.
- Typecheck, lint, and all 29 tests pass on the current tree.
