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

## 2. Feedback loop / learning (the README's feedback requirement)

- [ ] **Outcome scoring** — after a recommendation's horizon elapses, fetch the realized
      move and compute return + **alpha vs a benchmark (SPY)**; store `was_correct` + a
      one-paragraph lesson.
- [ ] **RAG-injected lessons** — retrieve relevant past outcomes + user feedback and
      prepend them to the next run's prompts (cheapest, highest-ROI learning mechanism).
- [ ] **Per-agent accuracy tracking** → dynamic confidence weights over time.
- [ ] **Learned aggregator** — replace the confidence-weighted vote with a meta-classifier
      once enough labeled history exists (the aggregation function is already isolated).

## 3. Data sources (replace stubs)

- [ ] **Price / indicators** — Alpha Vantage or Finnhub free tier; compute indicators
      locally (`technicalindicators`) to dodge rate limits. Paid swap: Polygon / Alpaca.
- [ ] **News / social sentiment** — Finnhub (Reddit + X), EODHD.
- [ ] Abstract each behind a provider interface in `backend/src/data/` so paid swaps are
      drop-in. Mind free-tier rate limits vs cron cadence × ticker count.

## 4. Scope & strategies

- [ ] **Scope editor** in the UI (symbols / asset classes / strategies / horizon).
- [ ] **Investor-persona strategies** (momentum, value, contrarian…) as a way to express
      user-defined strategy scope, biasing agent prompts.

## 5. Scheduling & reliability

- [ ] **Durable jobs** — graduate from system cron to BullMQ + Redis for retries/backoff
      and to process the feedback queue.
- [ ] **Checkpointing on** — attach the Postgres checkpointer to the graph so a failed
      scheduled run is recoverable mid-pipeline.

## 6. Cost & latency

- [ ] Confirm the deep/fast model split per node; bounded parallelism across symbols once
      provider rate limits are known.

## Guardrails to keep

- Prominent **"not financial advice"** disclaimer on every recommendation.
- **Point-in-time** data only; cite every quantitative claim (anti look-ahead / hallucination).
- Report **alpha vs benchmark**, not raw return; use walk-forward / out-of-sample eval.
