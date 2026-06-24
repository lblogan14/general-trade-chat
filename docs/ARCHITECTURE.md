# Architecture

## Monorepo layout

```
shared/      Zod schemas + types = the API contract (imported by backend & frontend)
backend/     Agent swarm (LangGraph.js), Hono API, cron entrypoint, Postgres persistence
frontend/    Vite + React 19 dashboard
```

`shared/` exports its TypeScript source directly (`exports: "./src/index.ts"`); both
apps consume it through their bundler (tsx / tsup / Vite), so there is no separate build
step and types are always in sync.

## The swarm graph (per symbol)

```
            ┌──> technical ──┐
  START ──> ├──> social ─────┼──> synthesize ──> END
            └──> search ─────┘
```

- **Fan-out**: the three analyst nodes run in parallel and each appends one
  `AgentSignal` to shared state (concat reducer). Workers never talk to each other —
  all coordination flows through `SwarmState`. This independence reduces groupthink.
- **Synthesis**: runs once after all analysts complete. Does deterministic
  **confidence-weighted aggregation** (`backend/src/swarm/synthesis.ts`) for the numeric
  verdict, then (in live mode) an LLM writes the concise thesis — reason then write,
  never concatenate.

`runSwarm(scope)` iterates the scope's symbols through the graph and assembles a
`RecommendationRun`.

### Key files

| File | Responsibility |
| --- | --- |
| `backend/src/agents/types.ts` | The stable `Agent` interface + `signalCore` schema |
| `backend/src/agents/registry.ts` | Active swarm roster (add an agent here) |
| `backend/src/agents/{technical,social,search}.ts` | The three agents (stub + live paths) |
| `backend/src/swarm/state.ts` | LangGraph `Annotation` state |
| `backend/src/swarm/graph.ts` | Graph wiring |
| `backend/src/swarm/synthesis.ts` | Confidence-weighted aggregation + thesis writer |
| `backend/src/llm/provider.ts` | Swappable LLM provider (`getChatModel({ tier })`) |
| `backend/src/persistence/*` | Drizzle schema, repositories, checkpointer, migration |
| `backend/src/api/app.ts` | Hono routes |
| `backend/src/scheduler/*` | Headless cron entrypoint + optional in-process scheduler |

## Cross-cutting design

- **Extensibility** — a new agent implements `Agent`, is added to the registry, and gets
  one node + START→node→synthesize edge pair. The synthesis layer consumes signals
  generically and does not change.
- **Stub vs live** — `AGENT_MODE=stub` (default) makes every agent return a deterministic
  mock signal: the whole pipeline (and CI) runs with no API keys, network, or DB.
  `AGENT_MODE=live` calls the configured LLM with enforced structured output.
- **Swappable LLM** — agents never import a provider SDK; they call `getChatModel({ tier })`.
  `tier: "fast"` for routine analysis, `"deep"` for synthesis (the cost lever). Switching
  providers is a config change (`LLM_PROVIDER`).
- **Persistence** — one Postgres instance holds app data (Drizzle: `runs`,
  `recommendations`, `feedback`) and the LangGraph checkpoint/long-term store. Persistence
  is best-effort in headless runs so stub demos work without a DB.
- **Point-in-time discipline** — every `Evidence` item carries an optional source +
  `observedAt` timestamp; live prompts forbid using information unavailable at decision
  time (anti look-ahead / anti hallucination).

## Data flow (live)

1. Cron (or `POST /api/runs`) calls `runSwarm(scope)`.
2. Per symbol, agents fetch their data (market/sentiment/research), the LLM returns a
   structured `AgentSignal`.
3. Synthesis aggregates → one `Recommendation` per symbol; the run is persisted.
4. The dashboard reads runs (`GET /api/runs`) and users submit feedback (`POST /api/feedback`).
5. (Roadmap) After the horizon elapses, recommendations are scored against actual market
   moves; outcomes + user feedback are RAG-injected as "lessons" into future runs.
