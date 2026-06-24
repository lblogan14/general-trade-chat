import type {
  AgentSignal,
  DiscoveredSymbol,
  PinnedSymbol,
  PreferredField,
  RunStatus,
  Scope,
} from "@gtas/shared";
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** One swarm run over a scope. */
export const runs = pgTable(
  "runs",
  {
    id: uuid("id").primaryKey(),
    status: text("status").$type<RunStatus>().notNull(),
    scope: jsonb("scope").$type<Scope>().notNull(),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  // Supports the `ORDER BY created_at DESC LIMIT n` access pattern of listRuns.
  (table) => [index("runs_created_at_idx").on(table.createdAt.desc())],
);

/** One synthesized recommendation (per symbol) belonging to a run. */
export const recommendations = pgTable(
  "recommendations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    symbol: text("symbol").notNull(),
    action: text("action").notNull(),
    conviction: real("conviction").notNull(),
    summary: text("summary").notNull(),
    keyDrivers: jsonb("key_drivers").$type<string[]>().notNull().default([]),
    risks: jsonb("risks").$type<string[]>().notNull().default([]),
    timeHorizon: text("time_horizon").notNull(),
    agentAgreement: text("agent_agreement").notNull(),
    signals: jsonb("signals").$type<AgentSignal[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("recommendations_run_id_idx").on(table.runId)],
);

/** User feedback on a recommendation — the human half of the feedback loop. */
export const feedback = pgTable(
  "feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    symbol: text("symbol").notNull(),
    rating: text("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("feedback_run_id_idx").on(table.runId)],
);

/**
 * The user preference pool. A single global row (this is a single-user app);
 * `id` is the fixed singleton key. The two curated halves (`pinned`, `fields`)
 * and the discovery output (`discovered`) are stored as JSON for simplicity —
 * the shared Zod schemas are the contract of record.
 */
export const pool = pgTable("pool", {
  id: text("id").primaryKey(),
  pinned: jsonb("pinned").$type<PinnedSymbol[]>().notNull().default([]),
  fields: jsonb("fields").$type<PreferredField[]>().notNull().default([]),
  discovered: jsonb("discovered").$type<DiscoveredSymbol[]>().notNull().default([]),
  maxSymbols: integer("max_symbols").notNull().default(15),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Daily OHLCV candles, cached so we refresh at most once/day per symbol and stay
 * within Alpha Vantage's tight free-tier quota. Composite (symbol, date) key.
 */
export const candles = pgTable(
  "candles",
  {
    symbol: text("symbol").notNull(),
    date: text("date").notNull(),
    open: real("open").notNull(),
    high: real("high").notNull(),
    low: real("low").notNull(),
    close: real("close").notNull(),
    volume: real("volume").notNull().default(0),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.symbol, table.date] })],
);

export type RunRow = typeof runs.$inferSelect;
export type RecommendationRow = typeof recommendations.$inferSelect;
export type PoolRow = typeof pool.$inferSelect;
export type CandleRow = typeof candles.$inferSelect;
