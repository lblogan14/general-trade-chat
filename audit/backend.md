# Backend & Shared Contract Audit

This audit covers `backend/src/**`, `shared/src/**`, and backend build config. The codebase is a clean, well-documented skeleton, but several real defects exist. The most consequential are correctness bugs in the swarm result/status path and the persistence module's eager pool creation, a contract gap where the API never validates its outgoing responses against the shared Zod schemas (and an unreachable `short` action), plus a hard dependency on Postgres for `POST /api/runs` and a missing graceful shutdown. A handful of exported-but-unused runtime schemas and the `agents` registry array are dead code.

**Count by severity:** Critical 2 · High 6 · Medium 8 · Low 6 (total 22)

---

### BE-01 — Critical Bug Run is always marked `"completed"` even when every symbol fails
- **Location:** `backend/src/swarm/run.ts:22-42`
- **What:** The per-symbol loop catches and logs errors but never records them. The returned run is hardcoded `status: "completed"` with no `error` field, regardless of how many symbols threw or whether `recommendations` is empty. A run where all three agents/synthesis failed for every symbol still reports success with `recommendations: []`.
- **Impact:** Silent data loss and misleading status. Downstream consumers (API responses, dashboard `latestRun`, feedback/prediction grading) cannot distinguish a genuine "no actionable calls" run from a total failure. The `runStatusSchema` `"failed"` state and `recommendationRun.error` field are effectively never produced by the live pipeline.
- **Fix:** Track failures (e.g. count caught errors / collect messages). Set `status: "failed"` and populate `error` when `recommendations.length === 0` and at least one symbol threw (or when all symbols threw); optionally a partial-success status. At minimum, fail the run when zero recommendations were produced for a non-empty scope.

### BE-02 — Critical Bug `db` eagerly instantiates a Pool at import time; `closePool()` leaves a dangling reference
- **Location:** `backend/src/persistence/db.ts:11-25`
- **What:** `export const db = drizzle(getPool(), { schema })` runs at module load, so importing `db.ts` immediately constructs a `pg.Pool` — defeating the documented "connects lazily… importing this module does not require a reachable database" intent (the *connection* is lazy, but the Pool object and its config are bound at import). Worse, `closePool()` does `await pool?.end(); pool = undefined;`, but `db` still holds the drizzle client bound to the **old, now-ended** pool. Any query through `db` after `closePool()` (e.g. a second scheduled run in-process, or migrate.ts reusing the module) hits an ended pool.
- **Impact:** After `closePool()` (called in `run-once.ts:21` and `migrate.ts:58`), the singleton `db` is permanently broken for the remainder of the process. `getPool()` will lazily create a *new* pool on next call, but `db` never re-binds to it, so repositories using `db` operate on the dead pool. In a long-lived process that closes and reopens, this is a latent "Cannot use a pool after calling end" failure.
- **Fix:** Make `db` lazy too (a getter/function that calls `getPool()` per access, or a `getDb()` that rebuilds the drizzle client when the pool is recreated). At minimum, do not export a `db` bound to a pool you intend to close and recreate.

### BE-03 — High Bug `POST /api/runs` and `/api/feedback` hard-fail without Postgres; run result is lost
- **Location:** `backend/src/api/app.ts:43-60`
- **What:** `POST /api/runs` runs the swarm synchronously, then calls `await saveRun(run)` with **no** try/catch. Unlike `runAndPersist` (which treats persistence as best-effort), the API requires a reachable DB. If Postgres is down, `saveRun` throws, the `onError` handler returns 500, and the freshly-computed run (potentially an expensive live LLM run) is discarded — the client gets no result at all. `/api/feedback` has the same hard DB dependency.
- **Impact:** In stub-mode demos / CI / any environment without Postgres, the documented "offline-friendly" promise does not hold for the API path. An expensive live run is thrown away on a transient DB blip.
- **Fix:** Either persist best-effort and still return the run (matching `runAndPersist`), or move the swarm behind a job queue (already noted in the comment) and return 202 with an id. At minimum, wrap `saveRun` and return the computed run even if persistence fails.

### BE-04 — High Bug Synthesis can never emit the `"short"` action; enum value is unreachable
- **Location:** `backend/src/swarm/synthesis.ts:45-51` vs `shared/src/recommendation.ts:6`
- **What:** `actionSchema` defines six actions: `buy | accumulate | hold | reduce | sell | short`. `actionFromNet()` only ever returns `buy | accumulate | hold | reduce | sell`. There is no branch producing `"short"`, so a strongly bearish net (≤ -0.5) maps to `"sell"`, never `"short"`. The DB column and frontend (`format.ts` styles a `short` badge, `glossary` defines it) expect `short` to be possible.
- **Impact:** Contract drift: a documented/typed action that the engine can never produce. Short-biased recommendations are mislabeled as `sell` (close-a-long) rather than `short` (open-a-short), which is a materially different trade.
- **Fix:** Decide the semantics and either (a) add a `short` branch to `actionFromNet` (e.g. very negative net + direction context), or (b) remove `short` from `actionSchema` if the system never shorts. Keep schema and producer in sync.

### BE-05 — High Issue API responses are never validated against the shared response schemas
- **Location:** `backend/src/api/app.ts:25-60`; schemas in `shared/src/api.ts`, `shared/src/recommendation.ts`, `shared/src/feedback.ts`
- **What:** Every route returns a plain object (`c.json({...})` / `c.json(run)` / `c.json({ runs })`) and casts health with `as const`. None of `healthResponseSchema`, `listRunsResponseSchema`, `recommendationRunSchema`, or `feedbackSchema` is imported or used to validate the outbound payload. The shared schemas are presented as "the single source of truth" the frontend relies on, but nothing enforces that the backend actually conforms.
- **Impact:** Contract can silently drift (e.g. BE-04's unreachable action, a missing `completedAt`, a non-datetime string) without any runtime guard; only the frontend's TS types would catch shape errors, and only at compile time, not against real wire data. The shared response schemas (`healthResponseSchema`, `listRunsResponseSchema`) are effectively dead (see BE-17).
- **Fix:** Parse outgoing payloads through the shared schemas in each handler (or at least in a response-validation middleware in non-prod), so drift surfaces immediately.

### BE-06 — High Bug `resolveScope()` can throw on malformed `GTAS_SCOPE_JSON` (JSON.parse outside safeParse)
- **Location:** `backend/src/swarm/run-and-persist.ts:9-18`
- **What:** `scopeSchema.safeParse(JSON.parse(raw))` — `JSON.parse` is called *outside* `safeParse`. `safeParse` only guards schema validation, not the parse. If `GTAS_SCOPE_JSON` is set to non-JSON (e.g. `AAPL,BTC`), `JSON.parse` throws a `SyntaxError` that is not caught here. The intended "fall back to default scope on invalid env" behavior fails.
- **Impact:** A typo'd env var crashes the headless cron entrypoint (`run-once.ts main()` → `process.exitCode = 1`) instead of falling back to `defaultScope`. The `logger.warn(... fallback_default ...)` branch is never reached for parse errors.
- **Fix:** Wrap `JSON.parse` in try/catch (or parse into `unknown` inside the try) and fall back to `defaultScope` on any parse/validation error.

### BE-07 — High Issue No graceful shutdown; pool and HTTP server are never closed on SIGINT/SIGTERM
- **Location:** `backend/src/index.ts:1-17`; `backend/src/persistence/db.ts:22`
- **What:** The server bootstrap calls `serve(...)` and optionally `startScheduler()`, but registers no signal handlers. On SIGTERM/SIGINT the process exits without `closePool()` or draining the in-process cron, despite `closePool()` existing precisely for this. The scheduler's `cron.schedule` is also never stored/stopped.
- **Impact:** Abrupt connection drops on deploy/restart; in containerized environments this can leak DB connections during rolling restarts and interrupt an in-flight scheduled run.
- **Fix:** Register `process.on("SIGTERM"/"SIGINT", ...)` to stop the cron task, close the HTTP server, and `await closePool()` before exiting.

### BE-08 — High Issue `withStructuredOutput<T>()` + `as unknown as BaseChatModel` defeats type safety on LLM output
- **Location:** `backend/src/agents/live.ts:21-28`, `backend/src/swarm/synthesis.ts:106-126`; casts in `backend/src/llm/provider.ts:48,69,79`
- **What:** `model.withStructuredOutput<SignalCore>(signalCoreSchema, ...)` passes an explicit generic *and* a Zod schema. The explicit `<T>` type argument is asserted, not derived from the schema, so if `signalCoreSchema` and `SignalCore`/`Thesis` diverge, TS won't catch it — the returned value is typed as `T` but only validated against the (possibly different) schema. The model itself is `as unknown as BaseChatModel` (Gemini) / `as new (cfg: unknown) => BaseChatModel` (OpenAI/Anthropic), erasing real provider typing. The result of `structured.invoke` is returned/used without re-validating against the contract schemas (`agentSignalSchema` / `recommendationSchema`).
- **Impact:** Live-mode agent output and synthesis output bypass the shared contract at runtime. A provider returning an out-of-range `confidence` or empty `rationale` would pass straight through (LangChain validates against `signalCoreSchema`, but the decorated `AgentSignal`/`Recommendation` are never validated against `agentSignalSchema`/`recommendationSchema`). The double-cast also hides genuine provider API incompatibilities.
- **Fix:** Drop the explicit generic and let the schema infer the type (`withStructuredOutput(signalCoreSchema)`), and validate the final assembled `AgentSignal`/`Recommendation` with the shared schemas before returning. Avoid `as unknown as BaseChatModel` where the provider class is actually assignable.

### BE-09 — Medium Bug Checkpointer is never wired into the compiled graph
- **Location:** `backend/src/persistence/checkpointer.ts:1-22`; `backend/src/swarm/graph.ts:45`
- **What:** `buildSwarmGraph()` calls `workflow.compile()` with no `checkpointer`. `getCheckpointer()` is only invoked from `migrate.ts:55` (to run `setup()` and create tables). So the durable-execution / recovery feature the checkpointer exists for is never active; the graph runs without persistence of intermediate state.
- **Impact:** A crash mid-run loses all progress; the "durable execution / mid-pipeline recovery and thread-scoped memory" benefit advertised in the checkpointer doc comment is not realized. The checkpoint tables are created by migrate but never written to at runtime. This is documented as intentional, but it means a Postgres dependency (`@langchain/langgraph-checkpoint-postgres`) and migration step exist for an unused feature.
- **Fix:** If durability is wanted, thread an optional checkpointer into `buildSwarmGraph()` and invoke with a `thread_id`. Otherwise document/remove the checkpointer + its migration to reduce surface area.

### BE-10 — Medium Issue `GET /api/runs` accepts unbounded / non-positive `limit`
- **Location:** `backend/src/api/app.ts:29-33`; `backend/src/persistence/repositories.ts:72`
- **What:** `limit = Number(c.req.query("limit") ?? 20)`; only `Number.isFinite` is checked. `?limit=100000`, `?limit=-5`, or `?limit=0` are all passed straight to `listRuns(limit)` → `.limit(limit)`. There is no upper bound or `>0` floor, and `listRuns` then runs an unbounded `inArray` over all returned run ids.
- **Impact:** A client can request an arbitrarily large page, causing a large query and a large `inArray` recommendation fetch (potential DoS / memory pressure). Negative/zero limits produce surprising SQL behavior.
- **Fix:** Clamp: `Math.min(Math.max(Math.trunc(limit) || 20, 1), 100)`. Consider validating `limit` with a small Zod schema.

### BE-11 — Medium Issue No pagination/index for `recommendations.symbol`; large `inArray` and full-table scans likely
- **Location:** `backend/src/persistence/schema.ts:5-46`; `backend/src/persistence/migrate.ts:44-45`
- **What:** Only `recommendations_run_id_idx` and `feedback_run_id_idx` exist. `runs` has no index on `created_at`, yet `listRuns` orders by `desc(runsTable.createdAt)` (line 73). As the table grows this becomes a full scan + sort on every list call.
- **Impact:** `GET /api/runs` (the dashboard's primary query) degrades over time. No index supports the `ORDER BY created_at DESC LIMIT n` access pattern.
- **Fix:** Add a `runs(created_at)` (descending) index in both `schema.ts` and the DDL.

### BE-12 — Medium Bug DDL vs Drizzle schema drift: `runs.id` default differs
- **Location:** `backend/src/persistence/schema.ts:6` vs `backend/src/persistence/migrate.ts:12`
- **What:** In the raw DDL, `runs.id` is `uuid PRIMARY KEY` (no default — app must supply it; it does, via `randomUUID()`). In `schema.ts`, `runs.id` is `uuid("id").primaryKey()` (also no default) — these match. **However** `recommendations.id` in schema uses `.defaultRandom()` (line 16) and DDL uses `DEFAULT gen_random_uuid()` (line 21) — these match — but `repositories.saveRun` (line 54) *also* supplies `id: randomUUID()` explicitly, so the DB default is dead for the app path and only relevant for `drizzle-kit generate`. More importantly, if a future `drizzle-kit generate` migration is adopted (as the migrate.ts comment instructs), the generated migration and the hand-written DDL are two independent sources of truth that can silently diverge (e.g. the missing `created_at` index difference, column ordering, the `runs.id` default). 
- **Impact:** Two schema sources (raw DDL bootstrap + drizzle `schema.ts`) must be kept in lockstep by hand; nothing enforces parity. Risk of production schema differing from the ORM's expectation.
- **Fix:** Pick one source of truth. Either switch the migrate step to the drizzle migrator (generated SQL from `schema.ts`) as the comment suggests, or generate the DDL from the schema. Don't maintain both by hand.

### BE-13 — Medium Issue CORS `origin` passed an array; behavior depends on Hono version and is unvalidated
- **Location:** `backend/src/api/app.ts:18`; `backend/src/env.ts:32-40`
- **What:** `cors({ origin: env.CORS_ORIGINS })` where `CORS_ORIGINS` is a parsed `string[]`. Hono's `cors` does accept a string array, but the env transform `.filter(Boolean)` can yield an **empty array** if `CORS_ORIGINS=""` is set, which changes CORS semantics (no origin allowed / reflection disabled) silently. There's no validation that at least one origin remains, and no support for wildcard or credentialed requests configuration.
- **Impact:** Misconfiguration (empty/whitespace env) silently breaks the frontend's cross-origin calls with an opaque CORS failure rather than a clear startup error.
- **Fix:** Validate non-empty after transform (Zod `.refine`), or fall back to the default origin when the list is empty; document the credentialed-CORS story.

### BE-14 — Medium Issue Env validation gaps: live mode can boot without a usable provider/key
- **Location:** `backend/src/env.ts:28-67`; enforced lazily in `backend/src/llm/provider.ts:41-43,70-72,82-84`
- **What:** `envSchema` makes all API keys `optional()` and applies no cross-field rule tying `AGENT_MODE=live` + `LLM_PROVIDER` to the required key. The only guard is thrown lazily inside `createGemini` (and OpenAI/Anthropic rely on `loadOptional` failing). So a `live` deployment with `LLM_PROVIDER=openai` but no `@langchain/openai` installed, or `gemini` with no `GOOGLE_API_KEY`, boots fine and only fails on the first run — potentially much later (e.g. first cron tick).
- **Impact:** Late, per-request failures instead of fail-fast at startup. Operators get a healthy `/api/health` (which even reports `agentMode`) while the swarm is non-functional.
- **Fix:** Add a `superRefine` to `envSchema`: when `AGENT_MODE==="live"`, require the key matching `LLM_PROVIDER`. Optionally validate provider package availability at startup.

### BE-15 — Medium Issue `migrate.ts` and `run-once.ts` set `process.exitCode` but never force exit; open pg pool can hang the process
- **Location:** `backend/src/persistence/migrate.ts:48-64`; `backend/src/scheduler/run-once.ts:11-27`
- **What:** Both entrypoints `await closePool()` on the happy path, but on the error path (`.catch`) they only set `process.exitCode = 1` without closing the pool. If `getPool()` created a pool before the error, the open pool's keep-alive handles can keep the event loop alive, so the process may not exit promptly (or at all) despite the non-zero exit code. `run-once.ts` also never closes the pool if `runAndPersist` throws.
- **Impact:** A failed migration or cron run can hang the process / container instead of exiting 1, masking failures in CI and orchestrators.
- **Fix:** In the `.catch` handlers, `await closePool()` (best-effort) before relying on exit, or call `process.exit(1)` after cleanup.

### BE-16 — Medium Issue `aggregate` "majority" vs "split" thresholds produce surprising labels at small N
- **Location:** `backend/src/swarm/synthesis.ts:35-41`
- **What:** With the fixed 3-agent swarm, `Math.ceil(3*2/3) = 2`. Any 2-of-3 plurality (e.g. 2 long, 1 neutral) is labeled `"majority"`, and the only ways to get `"split"` are configurations that can't occur with 3 agents and the prior branches (e.g. all distinct directions hits `top===1`, not unanimous, not contested since `longs!==shorts` when one is neutral, fails the `>= 2` majority check → `"split"`; but 1 long/1 short/1 neutral has `longs===shorts` → `"contested"`). Net: `"split"` is essentially unreachable for the current 3-agent roster, and a lone-dissenter 2-1 is called "majority" rather than the arguably more accurate "split". The contested branch also only fires on an *exact* long==short tie, so 2 long/1 short (genuinely contested directionally) is "majority".
- **Impact:** The `agentAgreement` signal — explicitly described as user-facing ("how contested the call is") — can mislabel a 2-1 directional disagreement as a confident "majority". `"split"` is dead in practice.
- **Fix:** Reconsider the thresholds for small N (e.g. treat any non-unanimous, non-contested 3-agent split with a dissenter as `"split"`), and base "contested" on opposing-direction presence rather than exact ties.

### BE-17 — Medium Dead code Shared response schemas `healthResponseSchema` and `listRunsResponseSchema` are never used at runtime
- **Location:** `shared/src/api.ts:12-23`
- **What:** `listRunsResponseSchema` and `healthResponseSchema` (the runtime Zod objects) are imported nowhere in backend or frontend (confirmed by repo-wide search). The frontend uses only the inferred *types* (`ListRunsResponse`, `TriggerRunInput`) and even hand-writes the health response type inline (`frontend/src/lib/api.ts:25`) instead of importing `HealthResponse`. The backend never validates against them (BE-05).
- **Impact:** Dead runtime validators; the contract they encode is unenforced on both ends. `HealthResponse` type is also unused (frontend duplicates the shape).
- **Fix:** Either use these schemas to validate responses (backend) / parse responses (frontend), or remove the unused runtime schemas and have the frontend import `HealthResponse`.

### BE-18 — Low Dead code `agents` registry array is exported but never imported
- **Location:** `backend/src/agents/registry.ts:11`
- **What:** `export const agents: readonly Agent[] = [...]` is never imported anywhere (graph.ts imports the individual agents `searchAgent, socialAgent, technicalAgent`, not `agents`). The doc comment claims "The graph builds one node per entry," but `graph.ts:29-43` hardcodes three `addNode` calls and three edges — adding an agent to `agents` does nothing.
- **Impact:** Dead export plus misleading documentation: the extensibility promise ("add it here… no other file needs to change") is false — you must also edit `graph.ts`. 
- **Fix:** Either drive `buildSwarmGraph` from the `agents` array (iterate to add nodes/edges) so the array is the single roster source, or delete the unused array and correct the comment.

### BE-19 — Low Dead code `getRun` reachable but `/api/runs/:id` has no corresponding shared schema/validation
- **Location:** `backend/src/persistence/repositories.ts:96-101`; `backend/src/api/app.ts:35-39`
- **What:** `getRun` *is* used (route + `frontend/src/lib/api.ts:27`), so not dead — but the `GET /api/runs/:id` route has no shared response schema (it returns a bare `RecommendationRun`) and does not validate the `:id` param as a UUID before querying. A non-UUID id is passed to `eq(runsTable.id, id)`, which Postgres rejects with a type error surfaced as a 500 via `onError`, not a clean 400.
- **Impact:** Malformed id yields a 500 instead of 400/404; no contract schema guards this response shape.
- **Fix:** Validate the param with `z.string().uuid()` and return 400 on failure; consider a shared schema for the single-run response.

### BE-20 — Low Issue Hardcoded API version `"0.0.0"` decoupled from package.json
- **Location:** `backend/src/api/app.ts:9`
- **What:** `const VERSION = "0.0.0"` is a literal, reported by `/api/health`. It will not track `backend/package.json` version bumps.
- **Impact:** `/api/health.version` becomes stale/misleading once the package version changes; observability/diagnostics lose value.
- **Fix:** Import the version from `package.json` (with `resolveJsonModule`) or inject via build-time env.

### BE-21 — Low Issue Scheduler cron task handle is discarded; cannot be stopped, and overlapping runs aren't prevented
- **Location:** `backend/src/scheduler/scheduler.ts:17-22`
- **What:** `cron.schedule(...)` return value is ignored, so the task can't be stopped on shutdown (compounds BE-07). There's also no guard against a new tick firing while a previous `runAndPersist` is still in flight (long live runs could overlap).
- **Impact:** No graceful scheduler shutdown; potential overlapping/concurrent swarm runs under slow live conditions, doubling cost and load.
- **Fix:** Store the task handle for `.stop()` on shutdown; add an "already running" guard (skip tick if previous run unfinished).

### BE-22 — Low Issue `stubSignal.generatedAt` uses `new Date().toISOString()`, breaking strict determinism of stub mode
- **Location:** `backend/src/agents/stub.ts:39`; also `synthesis.ts` recommendations carry these signals
- **What:** The stub is documented as "deterministic… stable per input," and direction/confidence/rationale are. But `generatedAt` is wall-clock, so the full `AgentSignal` (and the recommendation's embedded `signals`) differs run-to-run. The determinism test (`run.test.ts:28-32`) only checks `action`, so it passes, masking this.
- **Impact:** Snapshot tests or caching keyed on the full signal would be non-deterministic in stub mode, contradicting the documented contract.
- **Fix:** In stub mode, derive `generatedAt` deterministically (e.g. a fixed epoch or seeded value) if true determinism is desired; otherwise soften the doc comment.

---

## Notes / non-findings (verified OK)

- `saveRun` correctly wraps both inserts in `db.transaction` (atomic). `saveFeedback` uses `.returning()` and guards the empty result.
- `aggregate([])` returning `hold`/`split` is intentional and tested; the empty-signals `agreement: "split"` is reasonable.
- Backend **does** validate *inbound* requests (`triggerRunInputSchema`, `feedbackInputSchema`) — input validation is fine; only *output* validation is missing (BE-05).
- `loadOptional` dynamic import + try/catch is a reasonable pattern for optional providers; the actionable gap is the missing startup cross-check (BE-14).
- `scopeSchema` enforces sensible bounds (`symbols` 1–50, `comment`/`notes` max 2000), so input bounds on the swarm scope are adequate; the missing bound is on `GET /api/runs?limit` (BE-10).
