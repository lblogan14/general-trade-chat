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
| Frontend | Vite + React 19 + TanStack Query + Tailwind v4 |
| Contract | Zod schemas in `shared/` (single source of truth for FE/BE) |
| Tooling | Biome (lint + format), Vitest, tsup |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and
[docs/ROADMAP.md](docs/ROADMAP.md) for the research-backed feature plan.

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
