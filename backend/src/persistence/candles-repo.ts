import type { Candle } from "@gtas/shared";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./db.js";
import { type CandleRow, candles as candlesTable } from "./schema.js";

function rowToCandle(row: CandleRow): Candle {
  return {
    date: row.date,
    open: row.open,
    high: row.high,
    low: row.low,
    close: row.close,
    volume: row.volume,
  };
}

/** All stored candles for a symbol, oldest → newest. */
export async function getStoredCandles(symbol: string): Promise<Candle[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(candlesTable)
    .where(eq(candlesTable.symbol, symbol))
    .orderBy(asc(candlesTable.date));
  return rows.map(rowToCandle);
}

/**
 * When this symbol's candles were last refreshed from the provider, or null if
 * never stored. Used to throttle re-fetches and respect the API quota — the
 * candle *date* lags (last trading day), so freshness keys on fetch time.
 */
export async function lastFetchedAt(symbol: string): Promise<Date | null> {
  const db = getDb();
  const [row] = await db
    .select({ fetchedAt: candlesTable.fetchedAt })
    .from(candlesTable)
    .where(eq(candlesTable.symbol, symbol))
    .orderBy(desc(candlesTable.fetchedAt))
    .limit(1);
  return row?.fetchedAt ?? null;
}

/** Upsert a batch of candles for one symbol (idempotent on (symbol, date)). */
export async function upsertCandles(symbol: string, candles: Candle[]): Promise<void> {
  if (candles.length === 0) return;
  const db = getDb();
  const now = new Date();
  await db
    .insert(candlesTable)
    .values(
      candles.map((c) => ({
        symbol,
        date: c.date,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        fetchedAt: now,
      })),
    )
    .onConflictDoUpdate({
      // A day's candle can still be revised (e.g. today's partial bar) — refresh
      // OHLCV with the newly fetched values rather than ignoring the conflict.
      target: [candlesTable.symbol, candlesTable.date],
      set: {
        open: sql`excluded.open`,
        high: sql`excluded.high`,
        low: sql`excluded.low`,
        close: sql`excluded.close`,
        volume: sql`excluded.volume`,
        fetchedAt: now,
      },
    });
}
