# General Trading Agent Swarm Recommendation System

A swarm of specialized AI agents independently analyze the market; their structured
signals are synthesized into a **single, concise, actionable** trading recommendation
("swarm intelligence"). Runs on a schedule, with a user feedback loop and user-defined
scope (markets / asset classes / strategies).

> ⚠️ **Not financial advice.** This is AI-generated research for educational purposes only.

## Agents

- **Technical Analysis Agent** — price action + technical indicators → directional signal.
- **Social Gathering Agent** — social media sentiment + news → sentiment signal.
- **Search Agent** — market trends, macro indicators, catalysts (Google Search grounding) → research signal.

Each emits the same structured `AgentSignal` (direction, confidence, rationale, evidence).
A **synthesis node** does confidence-weighted aggregation and writes one `Recommendation`
per symbol. Adding an agent does not change the synthesis contract.

## Tech stack

| Layer | Choice |
| --- | --- |
| Monorepo | pnpm workspace: `backend/`, `frontend/`, `shared/` |
| Language | TypeScript (ESM), Node 22 LTS |
| Agents | LangGraph.js `StateGraph` (fan-out → synthesis) |
| LLM | Swappable provider layer — **Gemini** default (`@langchain/google-genai`), OpenAI/Anthropic optional |
| API | Hono + `@hono/node-server` |
| DB | Postgres (Drizzle ORM + LangGraph Postgres checkpointer) |
| Frontend | Vite + React 19 + TanStack Query + Tailwind v4 (dark trading-terminal control center) |
| Contract | Zod schemas in `shared/` (single source of truth for FE/BE) |
| Tooling | Biome (lint + format), Vitest, tsup |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and
[docs/ROADMAP.md](docs/ROADMAP.md) for the research-backed feature plan.

## Control-center dashboard

The frontend is a dark, bento-grid control center with a sidebar view switcher:

- **Today** — KPI strip (P&L, portfolio, win rate, confidence, daily allowance), the synthesized recommendation with a per-agent "how we got here" drill-down + source links, the agent swarm, performance, news, predictions, analysis, and journals.
- **Agents / Performance / Predictions / Analysis** — focused views (agent track records; equity-vs-benchmark + positions; predicted-vs-actual scatter + per-agent accuracy; allocation + sentiment).
- **Swarm Journal** — what the swarm decided each day. **My Decisions** — the user's own follow/watch/dismiss calls and outcomes, which become historical user data for the feedback loop.
- **News & Social** — sources behind the analysis, with sentiment tags and outbound links for verification.

### Built for beginners

The app is designed to help people with **no stock experience** understand the dashboard and the jargon, via a tiered "explain it to me" layer:

- **Inline term tooltips** — jargon (P&L, alpha, conviction…) shows a dotted underline; click for a plain-English definition + everyday analogy + "why it matters", with a "Learn more" link.
- **Per-section "?" icons** — every section explains, in ≤40 friendly words, what it is and how it helps you.
- **Learn page** — a searchable glossary of 50+ terms grouped by topic, each with an analogy and "why it matters".
- **First-run guided tour** — a short, dismissible walkthrough (re-launchable from the **"New here?"** help menu) that orients you across the key views.

All copy is zero-jargon and grounded in beginner sources (Investopedia, Robinhood Learn, Investor.gov); help affordances follow the W3C/WCAG patterns (keyboard-operable buttons, Escape to close, no color-only cues).

The dashboard is **frontend-first**: it renders from a deterministic mock generator
(`frontend/src/mock/dashboard.ts`) that conforms to the `@gtas/shared` contract, so the
backend paper-trading engine can drop in behind the same `DashboardSnapshot` shape later.
"Run swarm now" reshuffles the mock; paper-trading P&L, allowance, and predictions are simulated.

## Quick start

```bash
# 1. Install
pnpm install

# 2. Configure (works out of the box in stub mode — no keys needed)
cp .env.example .env

# 3. Run the swarm once, headless (stub mode → deterministic mock signals)
pnpm swarm:run

# 4. Dev servers (API on :3001, dashboard on :5173)
pnpm dev
```

### Going live

```bash
# Start Postgres and create tables + checkpoint store
pnpm db:up
pnpm db:migrate

# In .env: set AGENT_MODE=live and provide a key
#   GOOGLE_API_KEY=...   (https://aistudio.google.com/apikey)
pnpm dev
```

## Common commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run backend + frontend in parallel |
| `pnpm swarm:run` | Run the swarm once headlessly (the cron entrypoint) |
| `pnpm test` | Run all workspace tests (Vitest) |
| `pnpm lint` / `pnpm lint:fix` | Biome lint + format |
| `pnpm typecheck` | Type-check every package |
| `pnpm build` | Build all packages |
| `pnpm db:up` / `pnpm db:migrate` | Start Postgres / bootstrap schema |

Run a single test file: `pnpm --filter @gtas/backend exec vitest run src/swarm/run.test.ts`

## Scheduling

The recommendation pipeline is headless and independent of the frontend. In production,
point system/container cron (or a cloud scheduler) at the entrypoint:

```
30 13 * * 1-5   cd /app && pnpm swarm:run
```

An optional in-process scheduler exists too (`SCHEDULER_ENABLED=true`, `SWARM_CRON=...`).
