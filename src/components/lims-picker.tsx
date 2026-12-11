"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { DatabaseZap, RefreshCw, Search } from "lucide-react";
import { fetchFromLims, submitBatch, type LimsRow } from "@/app/actions";
import { fmtDate, plural } from "@/lib/format";
import { Empty, NoWrap } from "./ui";

type Fetched = Awaited<ReturnType<typeof fetchFromLims>>;

export function LimsPicker({ initial, canAfford }: { initial: Fetched; canAfford: number }) {
  const [rows, setRows] = useState<LimsRow[]>(initial.rows ?? []);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [error, setError] = useState(initial.error ?? "");
  const [loading, startLoad] = useTransition();
  const [submitting, startSubmit] = useTransition();

  const reload = () =>
    startLoad(async () => {
      setError("");
      const res = await fetchFromLims();
      if (res.error) return setError(res.error);
      setRows(res.rows!);
      setSelected((sel) => new Set([...sel].filter((id) => res.rows!.some((r) => r.sampleId === id && !r.inBatch))));
    });

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => !q || r.sampleId.toLowerCase().includes(q));
  }, [rows, query]);

  const selectable = shown.filter((r) => !r.inBatch);
  const allOn = selectable.length > 0 && selectable.every((r) => selected.has(r.sampleId));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () =>
    setSelected((s) => { const n = new Set(s); selectable.forEach((r) => (allOn ? n.delete(r.sampleId) : n.add(r.sampleId))); return n; });

  const count = selected.size;
  const short = count > canAfford;

  const submit = () =>
    startSubmit(async () => {
      setError("");
      const res = await submitBatch([...selected]);
      if (res?.error) setError(res.error);
    });

  if (!rows.length)
    return (
      <Empty icon={<DatabaseZap className="size-6" aria-hidden />} title={error ? "Couldn't load samples from LIMS" : "No samples waiting in LIMS"}>
        <p>{error || "Samples appear here once their GVCF is ready."}</p>
        <button className="btn mt-3" onClick={reload} disabled={loading}>{loading ? "Checking…" : "Check again"}</button>
      </Empty>
    );

  return (
    <div className="pb-24">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="text-ink-2">{plural(rows.length, "sample")} waiting in LIMS</p>
        <button className="btn btn-sm" onClick={reload} disabled={loading}><RefreshCw className={`size-3.5 ${loading ? "motion-safe:animate-spin" : ""}`} aria-hidden /> Refresh</button>
        <label className="relative ml-auto w-full sm:w-64">
          <span className="sr-only">Filter samples</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <input className="input h-8 pl-8" placeholder="Filter by sample ID" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      <div className="panel overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th className="w-10">
                <input type="checkbox" className="size-4 accent-brand" checked={allOn} onChange={toggleAll} disabled={!selectable.length} aria-label="Select all samples" />
              </th>
              <th>Sample</th>
              <th>Specimen</th>
              <th>Received</th>
              <th>Genome build</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              return (
                <tr key={r.sampleId} className={r.inBatch ? "text-ink-3" : "cursor-pointer hover:bg-wash"} onClick={() => !r.inBatch && toggle(r.sampleId)}>
                  <td>
                    <input type="checkbox" className="size-4 accent-brand" checked={selected.has(r.sampleId)} disabled={!!r.inBatch} onChange={() => toggle(r.sampleId)} onClick={(e) => e.stopPropagation()} aria-label={`Select ${r.sampleId}`} />
                  </td>
                  <td>
                    <span className="font-semibold"><NoWrap>{r.sampleId}</NoWrap></span>
                    {r.inBatch && (
                      <Link href={`/batches/${r.inBatch.id}`} onClick={(e) => e.stopPropagation()} className="link block text-[13px]">Already in {r.inBatch.code}</Link>
                    )}
                  </td>
                  <td className="text-ink-2">{r.specimenType}</td>
                  <td className="whitespace-nowrap">{fmtDate(r.receivedDate)}</td>
                  <td>{r.assembly}</td>
                </tr>
              );
            })}
            {!shown.length && (
              <tr><td colSpan={5} className="py-8 text-center text-ink-2">No samples match “{query}”.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper md:left-56">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 md:px-8">
          <p className="tabular-nums">{count ? `${plural(count, "sample")} selected` : "No samples selected"}</p>
          {(error || short) && (
            <p role="alert" className="text-sm font-semibold text-bad">
              {error || (
                <>
                  You have {plural(canAfford, "credit")}, 1 per report. Deselect {count - canAfford}, or{" "}
                  <Link href="/settings#funds" className="underline">buy credits</Link>.
                </>
              )}
            </p>
          )}
          <button className="btn btn-primary ml-auto px-4" disabled={!count || short || submitting} onClick={submit}>
            {submitting ? "Submitting…" : count ? `Submit batch of ${count}` : "Submit batch"}
          </button>
        </div>
      </div>
    </div>
  );
}
