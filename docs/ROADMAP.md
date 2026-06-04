# Roadmap

Research-backed enhancements, drawn from prior art in multi-agent trading systems
(TradingAgents / TauricResearch, ai-hedge-fund, TradingGroup, FinRobot). The current
skeleton implements the **independent fan-out → confidence-weighted synthesis** core;
the items below are the validated next steps, roughly in priority order.

## 1. Robustness patterns (improve recommendation quality)

- [ ] **Bull/Bear debate sub-graph** before synthesis — two agents advocate opposite
      sides for N rounds, a third reconciles. Most-cited robustness win; cheap to add as a
      LangGraph subgraph between the analysts and synthesis.
- [ ] **Risk-Manager node** — a dedicated stage that sizes positions / sets stops and can
      veto, separating "is the thesis good" from "how much should we bet."
- [ ] **Surface disagreement explicitly** — `agentAgreement` already exists; expose
      minority arguments in the UI (disagreement is signal, not noise).

## 2. Wire the dashboard to a real backend

The control-center UI is built and runs on a mock `DashboardSnapshot`
(`frontend/src/mock/dashboard.ts`). To make it real:

- [ ] **Paper-trading engine** — simulate "executing" recommendations against the daily
      capital allowance; track positions, realized/unrealized P&L, and the equity curve vs a
      benchmark. Persist to Postgres.
- [ ] **`GET /api/dashboard`** — assemble and return the `DashboardSnapshot` from real data;
      swap `useDashboard`'s queryFn off the mock.
- [ ] **Persist user decisions** (`POST /api/decisions`) — store the follow/watch/dismiss
      log so historical user data can personalize future runs (e.g. weight agents the user
      tends to trust; suppress calls they routinely dismiss).
- [ ] **Grade predictions** — resolve each prediction against the realized market move to
      populate accuracy + the predicted-vs-actual scatter.

## 3. Feedback loop / learning (the README's feedback requirement)

- [ ] **Outcome scoring** — after a recommendation's horizon elapses, fetch the realized
      move and compute return + **alpha vs a benchmark (SPY)**; store `was_correct` + a
      one-paragraph lesson.
- [ ] **RAG-injected lessons** — retrieve relevant past outcomes + user feedback and
      prepend them to the next run's prompts (cheapest, highest-ROI learning mechanism).
- [ ] **Per-agent accuracy tracking** → dynamic confidence weights over time.
- [ ] **Learned aggregator** — replace the confidence-weighted vote with a meta-classifier
      once enough labeled history exists (the aggregation function is already isolated).

## 4. Data sources (replace stubs)

- [ ] **Price / indicators** — Alpha Vantage or Finnhub free tier; compute indicators
      locally (`technicalindicators`) to dodge rate limits. Paid swap: Polygon / Alpaca.
- [ ] **News / social sentiment** — Finnhub (Reddit + X), EODHD.
- [ ] Abstract each behind a provider interface in `backend/src/data/` so paid swaps are
      drop-in. Mind free-tier rate limits vs cron cadence × ticker count.

## 5. Scope & strategies

- [ ] **Scope editor** in the UI (symbols / asset classes / strategies / horizon).
- [ ] **Investor-persona strategies** (momentum, value, contrarian…) as a way to express
      user-defined strategy scope, biasing agent prompts.

## 6. Scheduling & reliability

- [ ] **Durable jobs** — graduate from system cron to BullMQ + Redis for retries/backoff
      and to process the feedback queue.
- [ ] **Checkpointing on** — attach the Postgres checkpointer to the graph so a failed
      scheduled run is recoverable mid-pipeline.

## 7. Cost & latency

- [ ] Confirm the deep/fast model split per node; bounded parallelism across symbols once
      provider rate limits are known.

## Guardrails to keep

- Prominent **"not financial advice"** disclaimer on every recommendation.
- **Point-in-time** data only; cite every quantitative claim (anti look-ahead / hallucination).
- Report **alpha vs benchmark**, not raw return; use walk-forward / out-of-sample eval.
