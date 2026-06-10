import {
  type AssetClass,
  DEFAULT_MAX_SYMBOLS,
  type DiscoveredSymbol,
  type PinnedSymbol,
  POOL_MAX_SYMBOLS_LIMIT,
  type Pool,
  type PreferredField,
  SECTOR_LABELS,
  type Sector,
  sectorSchema,
} from "@gtas/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { sectionHelp } from "../../lib/help";
import { Panel } from "../ui/Panel";

const SECTORS = sectorSchema.options as Sector[];
const ASSET_CLASSES: AssetClass[] = ["equity", "crypto"];

const assetBadge: Record<AssetClass, string> = {
  equity: "bg-info/15 text-info ring-1 ring-info/30",
  crypto: "bg-warn/15 text-warn ring-1 ring-warn/30",
};

export function Watchlist() {
  const queryClient = useQueryClient();
  const poolQuery = useQuery({ queryKey: ["pool"], queryFn: api.getPool, retry: false });

  // Local working copy of the curated halves; synced from the server pool and
  // persisted on "Save". Discovered approvals/prunes are immediate mutations.
  const [pinned, setPinned] = useState<PinnedSymbol[]>([]);
  const [fields, setFields] = useState<PreferredField[]>([]);
  const [maxSymbols, setMaxSymbols] = useState<number>(DEFAULT_MAX_SYMBOLS);
  const [serverStamp, setServerStamp] = useState<string>("");

  // New-entry form state.
  const [newSymbol, setNewSymbol] = useState("");
  const [newSymbolClass, setNewSymbolClass] = useState<AssetClass>("equity");
  const [newSector, setNewSector] = useState<Sector>("technology");
  const [newFieldClass, setNewFieldClass] = useState<AssetClass>("equity");

  // Adopt server state whenever a newer pool arrives (and on first load).
  useEffect(() => {
    const pool = poolQuery.data;
    if (pool && pool.updatedAt !== serverStamp) {
      setPinned(pool.pinned);
      setFields(pool.fields);
      setMaxSymbols(pool.maxSymbols);
      setServerStamp(pool.updatedAt);
    }
  }, [poolQuery.data, serverStamp]);

  const onPoolSuccess = (pool: Pool) => {
    queryClient.setQueryData(["pool"], pool);
    // Force re-sync of the local copy to the freshly persisted server state.
    setServerStamp("");
  };

  const saveMutation = useMutation({
    mutationFn: () => api.updatePool({ pinned, fields, maxSymbols }),
    onSuccess: onPoolSuccess,
  });
  const discoverMutation = useMutation({
    mutationFn: api.discoverPool,
    onSuccess: onPoolSuccess,
  });
  const patchMutation = useMutation({
    mutationFn: api.patchDiscovered,
    onSuccess: onPoolSuccess,
  });

  const discovered = poolQuery.data?.discovered ?? [];
  const approvedCount = discovered.filter((d) => d.approved).length;
  const pinnedSet = new Set(pinned.map((p) => p.symbol));
  const dirty =
    poolQuery.data !== undefined &&
    (JSON.stringify(pinned) !== JSON.stringify(poolQuery.data.pinned) ||
      JSON.stringify(fields) !== JSON.stringify(poolQuery.data.fields) ||
      maxSymbols !== poolQuery.data.maxSymbols);

  function addSymbol() {
    const symbol = newSymbol.trim().toUpperCase();
    if (!symbol || pinnedSet.has(symbol)) return;
    setPinned((prev) => [...prev, { symbol, assetClass: newSymbolClass }]);
    setNewSymbol("");
  }

  function addField() {
    if (fields.some((f) => f.sector === newSector && f.assetClass === newFieldClass)) return;
    setFields((prev) => [...prev, { sector: newSector, assetClass: newFieldClass }]);
  }

  return (
    <Panel
      id="watchlist"
      title="Watchlist"
      icon="📋"
      subtitle="Curate the universe the swarm focuses on — pinned symbols and sectors to explore"
      help={sectionHelp.watchlist}
      action={
        <button
          type="button"
          onClick={() => saveMutation.mutate()}
          disabled={!dirty || saveMutation.isPending}
          className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white transition enabled:hover:bg-brand/90 disabled:opacity-40"
        >
          {saveMutation.isPending ? "Saving…" : dirty ? "Save changes" : "Saved"}
        </button>
      }
    >
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Pinned symbols */}
        <section>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Pinned symbols ({pinned.length})
          </h4>
          <div className="mb-3 flex flex-wrap gap-2">
            {pinned.length === 0 && (
              <p className="text-xs text-fg-subtle">No pinned symbols yet — add tickers below.</p>
            )}
            {pinned.map((p) => (
              <span
                key={p.symbol}
                className="inline-flex items-center gap-1.5 rounded-lg border border-edge/60 bg-canvas/40 py-1 pl-2 pr-1 text-sm text-fg"
              >
                <span className="font-mono font-semibold">{p.symbol}</span>
                <span className={`rounded px-1 text-[10px] ${assetBadge[p.assetClass]}`}>
                  {p.assetClass}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${p.symbol}`}
                  onClick={() => setPinned((prev) => prev.filter((x) => x.symbol !== p.symbol))}
                  className="grid h-4 w-4 place-items-center rounded text-fg-subtle hover:bg-raised hover:text-loss"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addSymbol()}
              placeholder="e.g. AAPL or BTC-USD"
              className="min-w-0 flex-1 rounded-lg border border-edge bg-canvas/40 px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-subtle focus:border-brand focus:outline-none"
            />
            <select
              value={newSymbolClass}
              onChange={(e) => setNewSymbolClass(e.target.value as AssetClass)}
              className="rounded-lg border border-edge bg-canvas/40 px-2 py-1.5 text-sm text-fg focus:border-brand focus:outline-none"
            >
              {ASSET_CLASSES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={addSymbol}
              className="rounded-lg border border-edge bg-raised px-3 py-1.5 text-sm text-fg hover:border-brand"
            >
              Add
            </button>
          </div>
        </section>

        {/* Preferred fields */}
        <section>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Preferred sectors ({fields.length})
          </h4>
          <div className="mb-3 flex flex-wrap gap-2">
            {fields.length === 0 && (
              <p className="text-xs text-fg-subtle">
                No sectors yet — add one and run Discover to surface tickers.
              </p>
            )}
            {fields.map((f) => (
              <span
                key={`${f.sector}-${f.assetClass}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-edge/60 bg-canvas/40 py-1 pl-2 pr-1 text-sm text-fg"
              >
                {SECTOR_LABELS[f.sector]}
                <button
                  type="button"
                  aria-label={`Remove ${SECTOR_LABELS[f.sector]}`}
                  onClick={() =>
                    setFields((prev) =>
                      prev.filter((x) => !(x.sector === f.sector && x.assetClass === f.assetClass)),
                    )
                  }
                  className="grid h-4 w-4 place-items-center rounded text-fg-subtle hover:bg-raised hover:text-loss"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <select
              value={newSector}
              onChange={(e) => setNewSector(e.target.value as Sector)}
              className="min-w-0 flex-1 rounded-lg border border-edge bg-canvas/40 px-2.5 py-1.5 text-sm text-fg focus:border-brand focus:outline-none"
            >
              {SECTORS.map((s) => (
                <option key={s} value={s}>
                  {SECTOR_LABELS[s]}
                </option>
              ))}
            </select>
            <select
              value={newFieldClass}
              onChange={(e) => setNewFieldClass(e.target.value as AssetClass)}
              className="rounded-lg border border-edge bg-canvas/40 px-2 py-1.5 text-sm text-fg focus:border-brand focus:outline-none"
            >
              {ASSET_CLASSES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={addField}
              className="rounded-lg border border-edge bg-raised px-3 py-1.5 text-sm text-fg hover:border-brand"
            >
              Add
            </button>
          </div>
        </section>
      </div>

      {/* Universe cap */}
      <div className="mt-5 flex items-center gap-3 rounded-xl border border-edge/60 bg-canvas/40 p-3">
        <label htmlFor="maxSymbols" className="text-xs font-semibold uppercase text-fg-muted">
          Max symbols / run
        </label>
        <input
          id="maxSymbols"
          type="range"
          min={1}
          max={POOL_MAX_SYMBOLS_LIMIT}
          value={maxSymbols}
          onChange={(e) => setMaxSymbols(Number(e.target.value))}
          className="flex-1 accent-brand"
        />
        <span className="w-8 text-right font-mono text-sm font-semibold text-fg">{maxSymbols}</span>
      </div>

      {/* Discovery */}
      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Discovered from sectors ({approvedCount}/{discovered.length} approved)
          </h4>
          <button
            type="button"
            onClick={() => discoverMutation.mutate()}
            disabled={fields.length === 0 || discoverMutation.isPending}
            className="rounded-lg border border-edge bg-raised px-3 py-1.5 text-xs font-semibold text-fg transition enabled:hover:border-brand disabled:opacity-40"
          >
            {discoverMutation.isPending ? "Discovering…" : "🔍 Discover tickers"}
          </button>
        </div>
        {discovered.length === 0 ? (
          <p className="text-xs text-fg-subtle">
            Add sectors above, then Discover to propose tickers. Approve the ones you want the swarm
            to analyze.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {discovered.map((d) => (
              <DiscoveredRow
                key={`${d.sector}-${d.symbol}`}
                d={d}
                busy={patchMutation.isPending}
                onApprove={() => patchMutation.mutate({ approve: [d.symbol], reject: [] })}
                onReject={() => patchMutation.mutate({ approve: [], reject: [d.symbol] })}
              />
            ))}
          </ul>
        )}
      </section>
    </Panel>
  );
}

function DiscoveredRow({
  d,
  busy,
  onApprove,
  onReject,
}: {
  d: DiscoveredSymbol;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <li className="flex items-center gap-2 rounded-lg border border-edge/50 bg-canvas/30 px-3 py-1.5 text-sm">
      <span className="font-mono font-semibold text-fg">{d.symbol}</span>
      <span className={`rounded px-1 text-[10px] ${assetBadge[d.assetClass]}`}>{d.assetClass}</span>
      <span className="text-xs text-fg-muted">{SECTOR_LABELS[d.sector]}</span>
      {d.source === "llm" && (
        <span className="rounded bg-brand/15 px-1 text-[10px] text-brand ring-1 ring-brand/30">
          AI
        </span>
      )}
      {d.rationale && (
        <span className="hidden truncate text-xs text-fg-subtle sm:inline" title={d.rationale}>
          {d.rationale}
        </span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {d.approved ? (
          <span className="rounded bg-gain/15 px-1.5 py-0.5 text-[10px] font-semibold text-gain ring-1 ring-gain/30">
            ✓ approved
          </span>
        ) : (
          <button
            type="button"
            onClick={onApprove}
            disabled={busy}
            className="rounded-lg bg-brand px-2 py-1 text-xs font-semibold text-white transition enabled:hover:bg-brand/90 disabled:opacity-40"
          >
            Approve
          </button>
        )}
        <button
          type="button"
          aria-label={`Remove ${d.symbol}`}
          onClick={onReject}
          disabled={busy}
          className="grid h-6 w-6 place-items-center rounded text-fg-subtle hover:bg-raised hover:text-loss disabled:opacity-40"
        >
          ✕
        </button>
      </span>
    </li>
  );
}
