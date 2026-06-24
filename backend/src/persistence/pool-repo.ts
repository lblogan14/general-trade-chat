import {
  DEFAULT_MAX_SYMBOLS,
  discoveredSymbolSchema,
  emptyPool,
  POOL_EPOCH,
  POOL_MAX_SYMBOLS_LIMIT,
  type Pool,
  pinnedSymbolSchema,
  poolSchema,
  preferredFieldSchema,
} from "@gtas/shared";
import { eq } from "drizzle-orm";
import type { ZodType } from "zod";
import { logger } from "../logger.js";
import { getDb } from "./db.js";
import { type PoolRow, pool as poolTable } from "./schema.js";

/** Singleton key — this is a single-user app, so there is exactly one pool row. */
const POOL_ID = "default";

/**
 * Session-scoped fallback: the last pool this process accepted. Gives the
 * watchlist read-your-writes consistency when the database is unreachable —
 * without it, a save would be confirmed and then denied by the next read,
 * wiping the user's list.
 */
let memoryPool: Pool | null = null;

/** Test hook: clear the in-memory fallback between cases. */
export function resetPoolMemory(): void {
  memoryPool = null;
}

/**
 * Parse a stored JSON array entry-by-entry, dropping anything that no longer
 * matches the contract. One malformed entry must never take the whole pool
 * down: callers would fall back to an empty pool and the next write would then
 * erase the row entirely.
 */
function parseItems<T>(schema: ZodType<T>, items: unknown, max: number): T[] {
  if (!Array.isArray(items)) return [];
  const out: T[] = [];
  for (const item of items) {
    if (out.length >= max) break;
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data);
    else logger.warn("pool.row_item_dropped", { error: r.error.message });
  }
  return out;
}

function rowToPool(row: PoolRow): Pool {
  // Array caps mirror poolSchema (pinned 50 / fields 20 / discovered 200).
  return poolSchema.parse({
    pinned: parseItems(pinnedSymbolSchema, row.pinned, 50),
    fields: parseItems(preferredFieldSchema, row.fields, 20),
    discovered: parseItems(discoveredSymbolSchema, row.discovered, 200),
    maxSymbols: Math.min(
      Math.max(Math.trunc(row.maxSymbols) || DEFAULT_MAX_SYMBOLS, 1),
      POOL_MAX_SYMBOLS_LIMIT,
    ),
    updatedAt: row.updatedAt.toISOString(),
  });
}

export interface PoolRead {
  pool: Pool;
  /** False when the value reflects only this process's memory, not the database. */
  persisted: boolean;
}

/**
 * Read the global pool. Never throws: when the database is unreachable it falls
 * back to the in-memory copy (or an epoch-stamped empty pool, so a fabricated
 * stamp can never look "newer" than the user's local edits).
 *
 * `persisted` is computed strictly from the read outcome: it is `true` only when
 * the returned value is what the database holds (a real row, or a never-saved
 * empty pool against a reachable DB). A read NEVER writes `memoryPool` — that
 * cell is the fallback for an unpersisted edit, and stamping it here would race
 * concurrent writers and produce torn reads.
 */
export async function loadPool(): Promise<PoolRead> {
  try {
    const db = getDb();
    const [row] = await db.select().from(poolTable).where(eq(poolTable.id, POOL_ID));
    if (row) return { pool: rowToPool(row), persisted: true };
    // DB reachable but no row: an unpersisted session edit (a save that reached
    // memory but not the DB) outranks "empty"; otherwise nothing was ever saved.
    if (memoryPool) return { pool: memoryPool, persisted: false };
    return { pool: emptyPool(POOL_EPOCH), persisted: true };
  } catch (err) {
    logger.warn("pool.read_failed", { error: String(err) });
    return { pool: memoryPool ?? emptyPool(POOL_EPOCH), persisted: false };
  }
}

/**
 * Upsert the global pool. Never throws: the value is always retained in memory
 * (so the session reads its own writes even if the DB is down) and the return
 * value reports whether it reached the database. `memoryPool` is assigned once,
 * after the write attempt settles — never speculatively before it.
 */
export async function savePool(pool: Pool): Promise<boolean> {
  try {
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
    memoryPool = pool;
    return true;
  } catch (err) {
    logger.warn("pool.persist_failed", { error: String(err) });
    // Not durably stored, but retain for the session so the edit isn't lost.
    memoryPool = pool;
    return false;
  }
}
