import type { AgentSignal, RunStatus, Scope } from "@gtas/shared";
import { index, jsonb, pgTable, real, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
export const recommendations = pgTable("recommendations", {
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
});

/** User feedback on a recommendation — the human half of the feedback loop. */
export const feedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id")
    .notNull()
    .references(() => runs.id, { onDelete: "cascade" }),
  symbol: text("symbol").notNull(),
  rating: text("rating").notNull(),
  comment: text("comment"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type RunRow = typeof runs.$inferSelect;
export type RecommendationRow = typeof recommendations.$inferSelect;
export type FeedbackRow = typeof feedback.$inferSelect;
