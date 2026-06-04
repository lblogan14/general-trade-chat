import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env.js";
import * as schema from "./schema.js";

/**
 * Single shared pg pool + Drizzle client. The pool connects lazily on first
 * query, so importing this module does not require a reachable database
 * (keeps stub-mode runs and tests offline-friendly).
 */
let pool: Pool | undefined;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: env.DATABASE_URL });
  }
  return pool;
}

export const db = drizzle(getPool(), { schema });

export async function closePool(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
