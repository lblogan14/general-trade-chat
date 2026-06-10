import { emptyPool, type Pool, poolSchema } from "@gtas/shared";
import { eq } from "drizzle-orm";
import { getDb } from "./db.js";
import { type PoolRow, pool as poolTable } from "./schema.js";

/** Singleton key — this is a single-user app, so there is exactly one pool row. */
const POOL_ID = "default";

function rowToPool(row: PoolRow): Pool {
  // Re-validate stored JSON against the contract so a stale/partial row can't
  // leak malformed data downstream; defaults fill any missing fields.
  return poolSchema.parse({
    pinned: row.pinned,
    fields: row.fields,
    discovered: row.discovered,
    maxSymbols: row.maxSymbols,
    updatedAt: row.updatedAt.toISOString(),
  });
}

/** Read the global pool, or a fresh empty pool if none has been saved yet. */
export async function getPool(): Promise<Pool> {
  const db = getDb();
  const [row] = await db.select().from(poolTable).where(eq(poolTable.id, POOL_ID));
  return row ? rowToPool(row) : emptyPool(new Date().toISOString());
}

/** Upsert the global pool. Returns the persisted value. */
export async function savePool(pool: Pool): Promise<Pool> {
  const db = getDb();
  const values = {
    id: POOL_ID,
    pinned: pool.pinned,
    fields: pool.fields,
    discovered: pool.discovered,
    maxSymbols: pool.maxSymbols,
    updatedAt: new Date(pool.updatedAt),
  };
  await db
    .insert(poolTable)
    .values(values)
    .onConflictDoUpdate({
      target: poolTable.id,
      set: {
        pinned: values.pinned,
        fields: values.fields,
        discovered: values.discovered,
        maxSymbols: values.maxSymbols,
        updatedAt: values.updatedAt,
      },
    });
  return pool;
}
