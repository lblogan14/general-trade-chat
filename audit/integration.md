# Frontend ↔ Backend Integration Audit

**Date:** 2026-06-04
**Scope:** Trading-dashboard monorepo. Backend (Hono) on `http://localhost:3001`, Frontend (Vite) on `http://localhost:5173`.
**Method:** `curl` against the live API, source comparison (`frontend/src/lib/api.ts` vs `backend/src/api/app.ts` vs `shared/src`), and Playwright browser checks across all hash views and interactions.

## Summary

The frontend dashboard is **entirely mock-driven**: `useDashboard` returns deterministic mock data and never calls the backend. None of the data-fetching client methods (`api.health/listRuns/getRun/triggerRun`) are wired into any component — they are dead code. The only real integration point is feedback submission (`api.sendFeedback`), and that path is **broken**: the feedback `runId` comes from a client-generated mock UUID that does not exist in the `runs` table, so the backend rejects it with a foreign-key 500 — yet the UI swallows the error and falsely reports "Thanks — feedback recorded." The "Run swarm now" button only re-rolls the local mock seed; it never triggers a backend run. The backend API itself is healthy and behaves correctly per the `@gtas/shared` contract (validation, status codes, no internal leakage). Two structural UI/integration gaps stand out: the broken-and-misleading feedback loop, and the complete absence of mobile navigation (sidebar is `hidden lg:flex` with no hamburger fallback).

NOTE ON PREMISE: The task brief stated "stub mode, NO database connected." Observed behavior contradicts this — a real Postgres IS connected and working: `GET /api/runs` returns persisted runs, and a POST→GET round-trip on `/api/runs/:id` succeeds. DB-backed endpoints did **not** 500 from a missing DB. The only 500 observed is a legitimate FK-constraint violation (INT-01), not a connectivity failure. Findings are reported against actual observed behavior.

**Counts by severity:** Critical: 1 · High: 3 · Medium: 3 · Low: 3 (Total: 10)

---

### INT-01 — Critical [Bug] Feedback submission fails with 500 but UI says "feedback recorded"
- **Location:** `frontend/src/components/FeedbackButtons.tsx`; `backend/src/api/app.ts` (`POST /api/feedback`); `backend/src/persistence/schema.ts` (feedback.runId FK); `frontend/src/mock/dashboard.ts` (`uuid()`)
- **What:** Clicking 👍 Helpful in the live app fires `POST http://localhost:5173/api/feedback` (proxied to backend) which returns **`[500] Internal Server Error`** with body `{"error":"Internal Server Error"}`. Browser console: `Failed to load resource: the server responded with a status of 500 (Internal Server Error) @ .../api/feedback`. Reproduced via curl with a valid-shape but non-existent runId: `POST /api/feedback {"runId":"11111111-1111-4111-8111-111111111111",...}` → `HTTP/1.1 500`. Root cause: `feedback.runId` has `references(() => runs.id)`; the dashboard's `latestRun.id` is generated client-side in the mock layer and was never persisted to `runs`, so the insert violates the FK constraint. `FeedbackButtons` wraps the call in `try { await api.sendFeedback(...) } catch { await sleep(300) }`, so on failure it still resolves the mutation as success and renders **"Thanks — feedback recorded."** The user-facing error path (`mutation.isError` → "Could not send feedback") is therefore unreachable in the mock-data app.
- **Impact:** The single real integration in the product is broken AND actively lies to the user. No feedback is ever persisted, while every user is told it was. The README's "feedback loop" feature is non-functional end to end.
- **Fix:** Decide on contract: either (a) drop the FK / allow feedback against unpersisted runs, or (b) make the dashboard fetch a real run so `runId` exists. Regardless, remove the silent `catch` swallow so genuine failures surface `mutation.isError`; only show "recorded" on a real 201.

---

### INT-02 — High [Issue] Dashboard never calls the backend — UI runs 100% on mock data
- **Location:** `frontend/src/lib/useDashboard.ts`; `frontend/src/App.tsx`
- **What:** On initial load and after navigating every view, Playwright shows **zero `/api/` network requests** (only after a feedback click does one `/api/feedback` POST appear). `useDashboard` calls `generateDashboard(seed)` from `frontend/src/mock/dashboard.ts` behind a 550 ms fake delay; the queryFn never touches `api`. All KPIs, recommendations, positions, news, predictions, and journal entries are synthetic.
- **Impact:** The frontend and backend are effectively two disconnected apps. The backend's real `runSwarm` output (e.g. `GET /api/runs`) is never displayed; the dashboard cannot reflect real runs, scope, or persisted state. Integration is unverified by the UI.
- **Fix:** Implement the planned `GET /api/dashboard` (or compose `GET /api/runs` + portfolio data) and swap `useDashboard`'s queryFn to `api.getDashboard()`. This is acknowledged as intentional "frontend-first" scaffolding, but it is the core integration gap.

---

### INT-03 — High [Bug] "Run swarm now" does not trigger a backend run
- **Location:** `frontend/src/App.tsx` (`onRun={() => setSeed((s) => s + 1)}`); `frontend/src/components/layout/TopBar.tsx`
- **What:** Clicking "Run swarm now" only increments the local `seed`, re-generating mock data. Playwright confirmed **no `/api/runs` POST** fires on click. The backend `POST /api/runs` endpoint exists and works (returns 201 with a real run), but the button is never wired to `api.triggerRun`.
- **Impact:** The primary call-to-action of the product is a no-op against the real system. Users believe they are running the agent swarm; they are only shuffling demo data.
- **Fix:** Wire `onRun` to `api.triggerRun({ scope })` with the current scope, then refetch/display the returned `RecommendationRun`.

---

### INT-04 — High [Issue] No mobile navigation — sidebar is `hidden lg:flex` with no hamburger
- **Location:** `frontend/src/components/layout/Sidebar.tsx` (`className="... hidden ... lg:flex"`); `frontend/src/components/layout/TopBar.tsx`
- **What:** At 375 px width the `<aside>` computes to `display:none` (measured: aside width 0, **0 of 9 nav buttons visible**, `offsetParent === null`). The sidebar only appears at the `lg` breakpoint (≥1024 px). TopBar contains only the Help popover and "Run swarm now" — no hamburger/menu toggle. The only way to change views on mobile is editing the URL hash or the Help → "Open the glossary (Learn)" link.
- **Impact:** Mobile/narrow-viewport users are trapped on the initial view (`#today`) with no means to reach Agents, Performance, Predictions, Analysis, Journal, My Decisions, or News. Effectively unusable on phones.
- **Fix:** Add a responsive hamburger/drawer in TopBar that opens the nav below `lg`, or make the sidebar collapsible instead of `hidden`.

---

### INT-05 — Medium [Dead code] `useDashboard` comment references a non-existent endpoint and client method
- **Location:** `frontend/src/lib/useDashboard.ts` (doc comment); `shared/src/dashboard.ts`
- **What:** The comment says to "swap the queryFn for `api.getDashboard()` hitting `GET /api/dashboard`." Neither exists: `api.getDashboard` is not defined in `frontend/src/lib/api.ts`, and `GET /api/dashboard` returns **`HTTP/1.1 404 Not Found`** (`curl`). The `dashboardSnapshotSchema` exists in shared but has no backend route producing it.
- **Impact:** Misleading guidance; the documented integration path cannot be followed as written. Signals an unfinished contract (the dashboard composite endpoint).
- **Fix:** Either implement `GET /api/dashboard` + `api.getDashboard()`, or update the comment to reflect the actual intended wiring.

---

### INT-06 — Medium [Dead code] Half of the typed API client is unused
- **Location:** `frontend/src/lib/api.ts`
- **What:** Of the five client methods (`health`, `listRuns`, `getRun`, `triggerRun`, `sendFeedback`), only `sendFeedback` is referenced anywhere in `frontend/src` (in `FeedbackButtons.tsx`). `health`, `listRuns`, `getRun`, and `triggerRun` have no call sites.
- **Impact:** Dead surface area; the typed contract exists but is exercised by nothing, so drift would go unnoticed. Reinforces INT-02/INT-03.
- **Fix:** Wire these into the dashboard/run flow (INT-02/03), or remove until needed.

---

### INT-07 — Medium [Issue] `VITE_API_BASE_URL` lives only in root `.env`; browser never sees it (proxy is the de-facto transport)
- **Location:** root `.env`; `frontend/vite.config.ts`; `frontend/src/lib/api.ts` (`const BASE = import.meta.env.VITE_API_BASE_URL ?? ""`)
- **What:** `VITE_API_BASE_URL=http://localhost:3001` is defined in the repo-root `.env`, but Vite loads `import.meta.env` from the **frontend** package dir, not the monorepo root. Observed: the feedback request went to **`http://localhost:5173/api/feedback`** (same-origin), i.e. `BASE` resolved to `""` and the request used the Vite dev **proxy** (`server.proxy["/api"]`), not the env var. The proxy target itself reads `process.env.VITE_API_BASE_URL` (Node side), which is likewise not loaded from the root `.env` by default and falls back to the hardcoded `http://localhost:3001`.
- **Impact:** The env var is inert in the browser; the app silently depends on the dev proxy. In a production build (no Vite proxy) with no frontend-scoped `VITE_API_BASE_URL`, `BASE=""` would target the frontend's own origin and all API calls would 404. Configuration is fragile and non-obvious.
- **Fix:** Put `VITE_API_BASE_URL` in a frontend-scoped env file (`frontend/.env`/`.env.local`) or configure `envDir` to the repo root, and document that dev relies on the proxy while prod relies on the env var.

---

### INT-08 — Low [Issue] Backend `onError` returns 500 for FK violations with no observability for the client
- **Location:** `backend/src/api/app.ts` (`app.onError`); `POST /api/feedback`
- **What:** The FK violation in INT-01 is caught by the generic `onError` handler → `{"error":"Internal Server Error"}`, 500. This is correct in that it does **not** leak internals (no stack trace, no SQL), and the server logs `api.error`. But a non-existent `runId` is really a client/data error (arguably 404/409), returned as an opaque 500.
- **Impact:** Clients cannot distinguish "your runId doesn't exist" from a real server fault, making INT-01 harder to diagnose. (Low because it does not leak and is logged.)
- **Fix:** Validate/lookup `runId` existence before insert and return 404/409 with a clear message; reserve 500 for genuine faults.

---

### INT-09 — Low [Issue] Health client return type is looser than the shared schema (minor contract drift)
- **Location:** `frontend/src/lib/api.ts` (`health` generic) vs `shared/src/api.ts` (`healthResponseSchema`)
- **What:** `api.health` is typed `{ status: string; agentMode: "stub"|"live"; version: string }`, while `healthResponseSchema` declares `status: z.literal("ok")`. The client widens `status` to `string` and does not import/reuse `HealthResponse` from `@gtas/shared`. Observed response is correct: `{"status":"ok","agentMode":"stub","version":"0.0.0"}`.
- **Impact:** Trivial type drift; the shared "single source of truth" schema is bypassed for this one method. No runtime effect today (method is also unused, see INT-06).
- **Fix:** Type `health` as `HealthResponse` from `@gtas/shared`.

---

### INT-10 — Low [Issue] Mock news data has headline/sentiment mismatches (cosmetic data quality)
- **Location:** `frontend/src/mock/dashboard.ts` (news generation)
- **What:** In the News & Social panel, "MSFT rallies as analysts lift price targets ahead of earnings" is tagged **▼bearish**, and "Traders trim MSFT exposure on profit-taking, charts show" is tagged **▲bullish** — headline text and sentiment label are randomly paired and contradict each other.
- **Impact:** Cosmetic only (mock data), but undermines demo credibility and could mask real sentiment-mapping bugs once the backend feeds real news. Not an integration defect.
- **Fix:** Derive mock sentiment from the headline template, or pair templates with consistent sentiments.

---

## Endpoint behavior reference (observed via curl)

| Request | Status | Body (abridged) |
|---|---|---|
| `GET /api/health` | 200 | `{"status":"ok","agentMode":"stub","version":"0.0.0"}` |
| `GET /api/runs` | 200 | `{"runs":[ ...persisted run... ]}` (real DB data) |
| `GET /api/runs/<random-uuid>` | 404 | `{"error":"Run not found"}` |
| `POST /api/runs` (valid scope) | 201 | full `RecommendationRun` (stub recommendations) |
| `POST /api/runs` (empty symbols/assetClasses) | 400 | `{"error":"Invalid scope","details":{...fieldErrors...}}` |
| `POST /api/runs` (non-JSON body) | 400 | `{"error":"Invalid scope","details":{"formErrors":["Expected object, received null"]...}}` |
| `POST /api/feedback` (valid, existing runId) | 201 | full `Feedback` record with id + createdAt |
| `POST /api/feedback` (bad runId format) | 400 | `{"error":"Invalid feedback","details":{"fieldErrors":{"runId":["Invalid uuid"]}}}` |
| `POST /api/feedback` (bad rating) | 400 | `{"error":"Invalid feedback","details":{"fieldErrors":{"rating":["Invalid enum value..."]}}}` |
| `POST /api/feedback` (valid format, NON-existent runId) | **500** | `{"error":"Internal Server Error"}` (FK violation — see INT-01/08) |
| `GET /api/dashboard` | 404 | `Not Found` (route not implemented — INT-05) |

**CORS:** `CORS_ORIGINS` defaults to `http://localhost:5173` (matches frontend origin). Preflight `OPTIONS /api/feedback` from that origin → `204` with `access-control-allow-origin: http://localhost:5173` and `access-control-allow-methods: GET,HEAD,PUT,POST,DELETE,PATCH`. Simple `GET` with `Origin` header echoes the allowed origin. CORS is correctly configured for dev.

**Transport:** Frontend uses the Vite dev **proxy** (`/api` → `http://localhost:3001`), not `VITE_API_BASE_URL` in the browser (see INT-07). Validation errors (400) are well-formed and do not leak internals; only the FK 500 is opaque.

## Browser checks (Playwright)

- **Console:** No errors/warnings on initial load or on any of the nine views (`#today #agents #performance #predictions #analysis #journal #decisions #news #learn`). The only console error in the whole session is the feedback 500 (INT-01).
- **Run swarm now:** No `/api/runs` request fired; mock seed re-rolled only (INT-03).
- **Feedback 👍:** Fired `POST /api/feedback` → 500; UI still showed "Thanks — feedback recorded." (INT-01).
- **Term popover (P&L):** Works — `aria-expanded` toggles true, plain-English definition renders.
- **Section "?" (Today's Recommendation):** Works — opens help popover, no errors.
- **Help menu ("New here?"):** Works — shows tour + glossary links.
- **Learn search:** Works — typing "alpha" filters to "1 terms" and shows the Alpha definition.
- **Resize 375px:** Sidebar `display:none`, 0/9 nav buttons visible, no hamburger → no mobile navigation (INT-04). No horizontal overflow observed (bodyScrollW 365 ≤ 375).
