import { emptyPool, POOL_EPOCH, type Pool } from "@gtas/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake a *reachable but empty* database: every select resolves to no rows, every
// upsert succeeds. The rest of the suite exercises the DB-unreachable (catch)
// path; this covers the branches `loadPool` takes when the DB is up with no row.
vi.mock("./db.js", () => ({
  getDb: () => ({
    select: () => ({ from: () => ({ where: () => Promise.resolve([]) }) }),
    insert: () => ({ values: () => ({ onConflictDoUpdate: () => Promise.resolve() }) }),
  }),
}));

import { loadPool, resetPoolMemory, savePool } from "./pool-repo.js";

describe("pool-repo against a reachable-but-empty DB", () => {
  beforeEach(() => resetPoolMemory());

  it("with no row and no memory returns an epoch-stamped empty pool, persisted:true", async () => {
    const { pool, persisted } = await loadPool();
    expect(persisted).toBe(true);
    expect(pool.updatedAt).toBe(POOL_EPOCH);
    expect(pool.pinned).toEqual([]);
  });

  it("after a successful save, a still-empty read serves memory as persisted:false", async () => {
    const saved: Pool = {
      ...emptyPool("2026-06-23T00:00:00.000Z"),
      pinned: [{ symbol: "AAPL", assetClass: "equity" }],
    };
    expect(await savePool(saved)).toBe(true);

    // The fake DB still returns no row, so the value can only come from memory —
    // and because it isn't in the DB, `persisted` must be false (not a torn true).
    const { pool, persisted } = await loadPool();
    expect(persisted).toBe(false);
    expect(pool.pinned.map((p) => p.symbol)).toEqual(["AAPL"]);
  });
});
