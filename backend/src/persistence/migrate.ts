import { logger } from "../logger.js";
import { closePool, getPool } from "./db.js";

/**
 * Bootstrap the app schema idempotently. This raw-DDL bootstrap keeps the
 * skeleton runnable with a single `pnpm db:migrate`. As the schema evolves,
 * generate versioned migrations with `pnpm db:generate` (drizzle-kit) and switch
 * this to the drizzle migrator — the schema of record lives in schema.ts.
 */
const DDL = /* sql */ `
CREATE TABLE IF NOT EXISTS runs (
  id           uuid PRIMARY KEY,
  status       text NOT NULL,
  scope        jsonb NOT NULL,
  error        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS recommendations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id          uuid NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  symbol          text NOT NULL,
  action          text NOT NULL,
  conviction      real NOT NULL,
  summary         text NOT NULL,
  key_drivers     jsonb NOT NULL DEFAULT '[]'::jsonb,
  risks           jsonb NOT NULL DEFAULT '[]'::jsonb,
  time_horizon    text NOT NULL,
  agent_agreement text NOT NULL,
  signals         jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS feedback (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id     uuid NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  symbol     text NOT NULL,
  rating     text NOT NULL,
  comment    text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pool (
  id          text PRIMARY KEY,
  pinned      jsonb NOT NULL DEFAULT '[]'::jsonb,
  fields      jsonb NOT NULL DEFAULT '[]'::jsonb,
  discovered  jsonb NOT NULL DEFAULT '[]'::jsonb,
  max_symbols integer NOT NULL DEFAULT 15,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candles (
  symbol     text NOT NULL,
  date       text NOT NULL,
  open       real NOT NULL,
  high       real NOT NULL,
  low        real NOT NULL,
  close      real NOT NULL,
  volume     real NOT NULL DEFAULT 0,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (symbol, date)
);

CREATE INDEX IF NOT EXISTS recommendations_run_id_idx ON recommendations(run_id);
CREATE INDEX IF NOT EXISTS feedback_run_id_idx ON feedback(run_id);
CREATE INDEX IF NOT EXISTS runs_created_at_idx ON runs(created_at DESC);
-- The composite PK (symbol, date) already serves per-symbol date scans; drop
-- the redundant index if an earlier bootstrap created it.
DROP INDEX IF EXISTS candles_symbol_date_idx;
`;

async function main(): Promise<void> {
  const pool = getPool();
  logger.info("migrate.start");
  await pool.query(DDL);

  // Set up LangGraph checkpoint tables in the same database, then release the
  // saver's own pg pool so this one-shot script actually exits.
  const { getCheckpointer, closeCheckpointer } = await import("./checkpointer.js");
  await getCheckpointer();
  await closeCheckpointer();

  logger.info("migrate.complete");
}

main()
  .catch((err) => {
    logger.error("migrate.failed", { error: String(err) });
    process.exitCode = 1;
  })
  .finally(() => closePool().catch(() => {}));
