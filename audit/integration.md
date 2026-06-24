# Frontend ↔ Backend Integration Audit — Round 2

**Date:** 2026-06-23
**Scope:** Re-audit of the backend (Hono, `:3001`) ↔ frontend (Vite, `:5173`) boundary against the *current* code, after Round 1's large fix batch (recorded in `audit/archive/round-1/`). Method: static cross-check of every route in `backend/src/api/app.ts` against its caller in `frontend/src/lib/api.ts` / `useDashboard.ts` / `usePool.ts` and the `@gtas/shared` schemas; trace of the watchlist/pool round trip and the "Run swarm now" → dashboard flow.

## Summary

The integration is in **good shape** and Round 1's contract changes hold together across the boundary. Every backend route maps to a typed `api.*` client method built on `@gtas/shared` types, all paths/methods agree (the Vite proxy forwards `/api` unmodified, the backend mounts routes at `/api` with no separate basePath), and every response is validated against its shared schema in dev via `checked()`. The new contract surface verified consistent on both sides: `persisted` on every `/api/pool*` response (warned in `Watchlist`), the `POOL_EPOCH` sentinel (prevents a fabricated stamp from out-ranking a local draft), `newsResponseSchema`/`quotesResponseSchema`/`candlesResponseSchema`, the `source: live|mock` field that gates the `FeedbackButtons` and the TopBar "demo data" badge, fail-soft 503s on `/api/runs/:id` & `/api/feedback`, the empty-body `POST /api/runs`, and the `manualRun` plumbing that lets a triggered run render without persistence. The watchlist round trip and the run→dashboard flow are both sound.

The remaining findings are minor. The most material is a **silent-success gap**: `api.triggerRun` resolves on any 201, but the backend returns 201 even for a `status: "failed"` run with zero recommendations — the frontend then drops it back to mock data with no error surfaced (INT-01). The rest are low-severity: `api.listRuns` sends no `limit` (relies on the backend default), `GET /api/runs/:id` still has no consumer, and a couple of cosmetic/robustness nits.

**Counts by severity:** Critical: 0 · High: 1 · Medium: 2 · Low: 3 (Total: 6)

---

## Endpoint inventory

| Route | Frontend caller | Status |
|---|---|---|
| `GET /api/health` | `api.health` → `App.tsx` healthQuery | OK |
| `GET /api/runs` | `api.listRuns` → `useDashboard.ts` | OK |
| `GET /api/runs/:id` | *(none)* | UNUSED |
| `POST /api/runs` | `api.triggerRun` → `App.tsx` runMutation | OK (see INT-01) |
| `GET /api/quotes` | `api.getQuotes` → `useDashboard.ts` | OK |
| `GET /api/news` | `api.getNews` → `useDashboard.ts` | OK |
| `POST /api/feedback` | `api.sendFeedback` → `FeedbackButtons.tsx` | OK |
| `GET /api/pool` | `api.getPool` → `usePool.ts` (Watchlist, MarketData) | OK |
| `PUT /api/pool` | `api.updatePool` → `Watchlist.tsx` saveMutation | OK |
| `POST /api/pool/discover` | `api.discoverPool` → `Watchlist.tsx` discoverMutation | OK |
| `PATCH /api/pool/discovered` | `api.patchDiscovered` → `Watchlist.tsx` patchMutation | OK |
| `GET /api/candles` | `api.getCandles` → `MarketData.tsx` candlesQuery | OK |

No frontend call hits a non-existent endpoint. `GET /api/dashboard` is correctly **not** called (Round 1 rewired `useDashboard` to compose `listRuns`+`quotes`+`news`); the only unused backend route is `GET /api/runs/:id`, kept for deep-linking per the Round-1 follow-up note.

---

### INT-01 — High [Bug] A triggered run that *fails* (201 + `status:"failed"`, zero recs) silently reverts the UI to mock with no error
- **Location:** `frontend/src/App.tsx:63-70` (`runMutation`); `frontend/src/lib/useDashboard.ts:31-38`; `backend/src/api/app.ts:113-131` (`POST /api/runs`); `backend/src/swarm/run.ts` (`status:"failed"` path)
- **What:** `POST /api/runs` always returns **201** with the computed run, even when every symbol failed and the run is `{ status: "failed", recommendations: [] }` (this is intentional per Round-1 BE-01/#8 — the run is never discarded). `api.triggerRun` only throws on a non-2xx (`api.ts:24-27`), so `runMutation.onSuccess` fires for a failed run: it calls `setManualRun(run)` and invalidates `["dashboard"]`. But in `useDashboard` the `manualRun` is only adopted when `manualRun.recommendations.length > 0` (`useDashboard.ts:33`); a failed/empty run fails that guard, so `realRun` stays whatever `listRuns` returned (often nothing), `source` resolves to `"mock"`, and the dashboard quietly shows fabricated demo data. The "Run swarm now" spinner clears with no message; the user has no signal that the run failed.
- **Impact:** In live mode a genuinely failed swarm run (e.g. provider error on every symbol) is indistinguishable from "nothing happened" — the primary CTA appears to succeed but shows demo data. The honest 503/4xx paths Round 1 added for `/api/runs/:id` and `/api/feedback` are bypassed here because a failed run is a 201, not an error status.
- **Fix:** In `runMutation.onSuccess`, branch on `run.status === "failed"` (or `recommendations.length === 0`) and surface a toast/banner ("Run failed — see logs") instead of treating it as success; optionally still keep the mock fallback but disclose it. Alternatively have `useDashboard` distinguish "triggered but empty" from "never triggered" so the TopBar can show a failed state.

---

### INT-02 — Medium [Issue] `api.listRuns` sends no `limit`; depends on the backend's hard-coded default
- **Location:** `frontend/src/lib/api.ts:33` (`listRuns: () => http("/api/runs")`); `backend/src/api/app.ts:81-95`
- **What:** The client calls `/api/runs` with no query string, so the backend falls back to `limit = 20`. `useDashboard` then picks the first run with `recommendations.length > 0` (`useDashboard.ts:26`). The contract has a `limit` parameter the client never exercises, and if more than 20 newer empty/failed runs accumulate ahead of the last good one, the dashboard would find no live run and silently fall to mock — an unlikely but real coupling to the magic default.
- **Impact:** Low functional risk today (single-user, runs ordered newest-first), but the frontend's "find the latest run with recommendations" intent is implicit in a server default rather than expressed in the request. Drift in the default (or a burst of failed runs) would degrade the dashboard to mock with no warning.
- **Fix:** Either pass an explicit `?limit=` from the client, or add a backend `?status=completed` / "latest non-empty" filter so the frontend's selection logic isn't at the mercy of pagination. Documented as a Round-1 follow-up; still open.

---

### INT-03 — Medium [Issue] `GET /api/runs/:id` has no frontend consumer (dead contract surface)
- **Location:** `backend/src/api/app.ts:97-109`; no caller in `frontend/src/`
- **What:** The single-run route (with UUID validation → 400, fail-soft 503, 404-on-missing) is fully implemented and schema-checked but never called by the frontend — `useDashboard` uses the list endpoint and slices client-side. Confirmed by grepping all `api.*` call sites: there is no `getRun`/`api.getRun` method in the client at all (the client method was removed in Round 1; the route remains).
- **Impact:** Dead surface area: the route's behavior (and its `recommendationRunSchema` round-trip) is exercised only by `app.test.ts`, so client/route drift on this path would go unnoticed in the UI. Harmless but unverified-by-UI.
- **Fix:** Acceptable to keep for deep-linking/debugging (as the Round-1 note says), but either add a `api.getRun(id)` client method + a use (e.g. a `#run/:id` deep link) or drop the route until needed.

---

### INT-04 — Low [Issue] Watchlist "Save changes" → "Saved" even when `persisted: false`
- **Location:** `frontend/src/components/sections/Watchlist.tsx:85-93` (`onPoolSuccess` → `adopt`), `:144-152` (button label), `:167-173` (warning banner)
- **What:** When the DB is down, `PUT /api/pool` returns 200 with `{ ...pool, persisted: false }`. `saveMutation.onSuccess` adopts that pool, so `dirty` becomes false and the button reads **"Saved"** — while the amber "Database unreachable — kept for this session only" banner is simultaneously shown. The button affordance ("Saved") technically contradicts the banner ("not durably stored").
- **Impact:** Cosmetic / mild mixed-message. The banner does disclose the truth, so this is not the Round-1 "lies about saving" critical (that's fixed) — just a label that could read "Saved (session)" to match the banner.
- **Fix:** When `!persisted`, label the button "Saved for session" (or keep it neutral) so the two UI elements agree.

---

### INT-05 — Low [Issue] `useDashboard` mock `generatedAt` uses wall-clock `Date.now()`, not a deterministic/request-stable value
- **Location:** `frontend/src/lib/useDashboard.ts:47` (`generateDashboard(seed, Date.now(), ...)`)
- **What:** The mock snapshot's `generatedAt` is stamped with `Date.now()` at fetch time. The downstream relative-time consistency fix from Round 1 (#25) threads `data.generatedAt` as the single `now` into the panels (`App.tsx:102`), so this is internally consistent *within* a render. But unlike the backend stub (`generatedAt` is a fixed deterministic timestamp per Round-1 BE-22), the frontend mock path re-stamps on every refetch, so two fetches of the same seed differ.
- **Impact:** Negligible — only affects the mock/demo path; live data carries the real run's timestamps. Could cause flickering relative times across refetches in demo mode.
- **Fix:** Derive the mock `now` from the seed (or pass a stable epoch) if deterministic demo output is desired; otherwise document as intentional.

---

### INT-06 — Low [Issue] `runMutation.onError` reshuffles the mock seed, conflating "backend down" with "new demo run"
- **Location:** `frontend/src/App.tsx:69` (`onError: () => setSeed((s) => s + 1)`)
- **What:** When `api.triggerRun` throws (backend unreachable / 5xx), the handler bumps `seed`, which re-rolls `generateDashboard`. So a *failed* "Run swarm now" produces fresh demo recommendations — visually it looks like the run succeeded with new results, even though nothing reached the backend. Combined with the TopBar "demo data" badge this is disclosed, but the action's success/failure is not.
- **Impact:** Low — the badge already says "demo data" so the user isn't told it's live; but the spinner-then-new-data pattern reads as success. Overlaps conceptually with INT-01 (no failure surfaced on the run CTA).
- **Fix:** On `onError`, surface a transient "Couldn't reach the backend — showing demo data" message rather than silently regenerating; keep the reshuffle if a populated demo view is desired.

---

## Round-1 fixes re-verified (holding together)

- **`persisted` flag:** `poolResponseSchema` (`shared/src/pool.ts:118-121`) is returned by all four `/api/pool*` routes via `mergeAndSavePool`/`loadPool`; `Watchlist.tsx:106,167` reads it and shows the session-only warning. Consistent.
- **`POOL_EPOCH` sentinel:** stamped on the empty fallback in `pool-repo.ts:88,91`; `Watchlist.tsx:82` only adopts a refetched pool when `pool.updatedAt !== adopted.updatedAt` and not dirty, so an epoch-stamped empty pool can't clobber a draft. Consistent.
- **`source: live|mock`:** in `dashboardSnapshotSchema`, set by `generateDashboard` (`mock/dashboard.ts:159-160`), consumed by `App.tsx:132,199` to gate `FeedbackButtons` (`TodayRecommendation.tsx:238`) and the TopBar badge (`TopBar.tsx:53-58`). Feedback is correctly disabled on mock data. Consistent.
- **Fail-soft 503s:** `GET /api/runs/:id` and `POST /api/feedback` return 503 on storage failure and 404 on missing run (`app.ts:104-106,157-165`); `FeedbackButtons` surfaces `mutation.isError` honestly (`FeedbackButtons.tsx:54-56`) and only shows success on a real resolve. Consistent.
- **Empty-body `POST /api/runs`:** `app.ts:115` (`.catch(() => ({}))`) + optional `scope` → builds scope from the pool. `api.triggerRun({})` sends `{}`. Consistent.
- **`manualRun` plumbing:** `App.tsx:46,65` → `useDashboard(seed, manualRun)` → preferred when newer & non-empty (`useDashboard.ts:31-38`). Works without a DB. Consistent (caveat INT-01 for the failed-run case).
- **`newsResponseSchema`:** `shared/src/news.ts:38-41`, returned by `/api/news` (`app.ts:144`), typed in `api.getNews`, consumed in `useDashboard.ts:44`. `surfacedBy:"search"` and sentiment fields from `market.ts` match the schema. Consistent.
- **Health badge on unreachable backend:** `healthQuery` has `retry:false`; on failure `App.tsx:198` falls back to `agentMode:"stub"`, so the badge shows "demo data" (TopBar requires `agentMode==="live" && dataSource==="live"`). Correct.

## Transport / schema notes

- **Proxy + basePath:** Vite proxies `/api` → `http://localhost:3001` with `changeOrigin` and **no rewrite** (`vite.config.ts:19-24`); the backend registers all routes under `/api` directly (no Hono basePath). The path that leaves the browser (`/api/...`) is exactly what the backend matches. `BASE` is `""` in dev (proxy) and the build-time `VITE_API_BASE_URL` in prod (`envDir:".."` so the root `.env` is read both browser- and proxy-side — Round-1 INT-07/#20 fix verified).
- **Schemas single-sourced:** the client imports only `@gtas/shared` types (`api.ts:1-15`); no locally duplicated response shapes were found. The backend re-validates outbound payloads with `checked()` against the same schemas in non-prod.
- **`candleSeriesSchema.source`** (`alpha_vantage|synthetic`) matches `candles.ts:51,67,76,79`; `MarketData.tsx:45,127` keys its "simulated" warning off `source==="synthetic"`. Consistent.
