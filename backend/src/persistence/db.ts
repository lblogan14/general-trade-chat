import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env.js";
import * as schema from "./schema.js";

/**
 * Lazy pg pool + Drizzle client. Nothing connects at import time, and the
 * Drizzle client is (re)bound to the *current* pool — so after `closePool()`
 * a subsequent `getDb()` transparently builds a fresh pool + client instead of
 * querying a dead one.
 */
type Db = ReturnType<typeof drizzle<typeof schema>>;

let pool: Pool | undefined;
let dbInstance: Db | undefined;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: env.DATABASE_URL });
    dbInstance = drizzle(pool, { schema });
  }
  return pool;
}

export function getDb(): Db {
  if (!dbInstance) {
    getPool();
  }
  // dbInstance is set by getPool() above.
  return dbInstance as Db;
}

export async function closePool(): Promise<void> {
  await pool?.end();
  pool = undefined;
  dbInstance = undefined;
}
