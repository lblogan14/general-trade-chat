import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { env } from "../env.js";

/**
 * LangGraph checkpointer backed by the same Postgres instance. Enables durable
 * execution / mid-pipeline recovery and thread-scoped memory.
 *
 * Not wired into {@link buildSwarmGraph} by default so the swarm runs offline in
 * stub mode. To enable: pass `{ checkpointer: await getCheckpointer() }` to
 * `workflow.compile()` and invoke with a `thread_id` in `configurable`.
 */
let saver: PostgresSaver | undefined;

export async function getCheckpointer(): Promise<PostgresSaver> {
  if (!saver) {
    saver = PostgresSaver.fromConnString(env.DATABASE_URL);
    // Creates checkpoint tables if absent. Safe to call repeatedly; run during
    // bootstrap/migration rather than on every cold start.
    await saver.setup();
  }
  return saver;
}

/**
 * Release the saver's own pg pool (it is separate from the app pool in db.ts).
 * Without this, one-shot scripts like `pnpm db:migrate` linger on idle
 * connections after finishing.
 */
export async function closeCheckpointer(): Promise<void> {
  if (saver) {
    await saver.end();
    saver = undefined;
  }
}
