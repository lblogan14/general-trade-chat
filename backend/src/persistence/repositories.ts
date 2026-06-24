import { randomUUID } from "node:crypto";
import type { Feedback, FeedbackInput, Recommendation, RecommendationRun } from "@gtas/shared";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "./db.js";
import {
  feedback as feedbackTable,
  type RecommendationRow,
  type RunRow,
  recommendations as recsTable,
  runs as runsTable,
} from "./schema.js";

function rowToRecommendation(r: RecommendationRow): Recommendation {
  return {
    symbol: r.symbol,
    action: r.action as Recommendation["action"],
    conviction: r.conviction,
    summary: r.summary,
    keyDrivers: r.keyDrivers,
    risks: r.risks,
    timeHorizon: r.timeHorizon as Recommendation["timeHorizon"],
    agentAgreement: r.agentAgreement as Recommendation["agentAgreement"],
    signals: r.signals,
  };
}

function rowToRun(run: RunRow, recs: RecommendationRow[]): RecommendationRun {
  return {
    id: run.id,
    status: run.status,
    scope: run.scope,
    recommendations: recs.map(rowToRecommendation),
    error: run.error ?? undefined,
    createdAt: run.createdAt.toISOString(),
    completedAt: run.completedAt?.toISOString(),
  };
}

/** Persist a completed run and its recommendations in a single transaction. */
export async function saveRun(run: RecommendationRun): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.insert(runsTable).values({
      id: run.id,
      status: run.status,
      scope: run.scope,
      error: run.error ?? null,
      createdAt: new Date(run.createdAt),
      completedAt: run.completedAt ? new Date(run.completedAt) : null,
    });

    if (run.recommendations.length > 0) {
      await tx.insert(recsTable).values(
        run.recommendations.map((rec) => ({
          id: randomUUID(),
          runId: run.id,
          symbol: rec.symbol,
          action: rec.action,
          conviction: rec.conviction,
          summary: rec.summary,
          keyDrivers: rec.keyDrivers,
          risks: rec.risks,
          timeHorizon: rec.timeHorizon,
          agentAgreement: rec.agentAgreement,
          signals: rec.signals,
        })),
      );
    }
  });
}

/** Most recent runs (with their recommendations), newest first. */
export async function listRuns(limit = 20): Promise<RecommendationRun[]> {
  const db = getDb();
  const runRows = await db.select().from(runsTable).orderBy(desc(runsTable.createdAt)).limit(limit);
  if (runRows.length === 0) return [];

  // Deterministic recommendation order — without it the UI churns per request.
  const recRows = await db
    .select()
    .from(recsTable)
    .where(
      inArray(
        recsTable.runId,
        runRows.map((r) => r.id),
      ),
    )
    .orderBy(asc(recsTable.symbol));

  const byRun = new Map<string, RecommendationRow[]>();
  for (const rec of recRows) {
    const list = byRun.get(rec.runId) ?? [];
    list.push(rec);
    byRun.set(rec.runId, list);
  }

  return runRows.map((run) => rowToRun(run, byRun.get(run.id) ?? []));
}

export async function getRun(id: string): Promise<RecommendationRun | null> {
  const db = getDb();
  const [run] = await db.select().from(runsTable).where(eq(runsTable.id, id));
  if (!run) return null;
  const recs = await db
    .select()
    .from(recsTable)
    .where(eq(recsTable.runId, id))
    .orderBy(asc(recsTable.symbol));
  return rowToRun(run, recs);
}

/** Persist user feedback on a recommendation. */
export async function saveFeedback(input: FeedbackInput): Promise<Feedback> {
  const db = getDb();
  const id = randomUUID();
  const [row] = await db
    .insert(feedbackTable)
    .values({
      id,
      runId: input.runId,
      symbol: input.symbol,
      rating: input.rating,
      comment: input.comment ?? null,
    })
    .returning();

  if (!row) throw new Error("Failed to persist feedback");
  return {
    id: row.id,
    runId: row.runId,
    symbol: row.symbol,
    rating: row.rating as Feedback["rating"],
    comment: row.comment ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}
