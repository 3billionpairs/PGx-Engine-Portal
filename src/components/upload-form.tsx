"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { FilePlus2, Pill, Search, Trash2, Upload } from "lucide-react";
import { uploadBatch, uploadLinks } from "@/app/actions";
import { plural } from "@/lib/format";
import type { Drug } from "@/lib/lims";

type Build = "" | "hg19" | "hg38";
type Row = { key: string; file: File; sampleId: string; assembly: Build; drugs: string[] };

// Files go straight to Supabase Storage, which takes up to 50 MB a file on its Free plan.
const MAX_FILE = 50 * 1024 * 1024;
const ACCEPT = ".vcf,.gz";
/** "TSVC_variants_IonXpress_094.genome.vcf" → "TSVC_variants_IonXpress_094" */
const idFromName = (name: string) =>
  name.replace(/(\.g(enome)?)?\.vcf(\.gz)?$|\.gz$/i, "").replace(/[^\w.-]+/g, "-").slice(0, 64) || "sample";
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** New batch from gVCF files on the lab's computer. Patient details are added later, before signing. */
export function UploadForm({ drugs, canAfford }: { drugs: Drug[]; canAfford: number }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [editing, setEditing] = useState<string | null>(null); // the row whose drugs are being chosen
  const [error, setError] = useState("");
  const [step, setStep] = useState(""); // "Uploading 2 of 5…" while submitting
  const [pending, start] = useTransition();

  const add = (list: FileList | null) => {
    // Copied now: the input is cleared right after this call, which empties the live FileList
    // before React may run the update below.
    const files = [...(list ?? [])].map((file) => ({ key: crypto.randomUUID(), file, sampleId: idFromName(file.name), assembly: "" as Build, drugs: [] }));
    if (files.length) setRows((rs) => [...rs, ...files]);
  };
  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const total = rows.reduce((n, r) => n + r.file.size, 0);
  const incomplete = rows.filter((r) => !r.assembly || !r.drugs.length || !r.sampleId.trim()).length;
  const short = rows.length > canAfford;
  const tooBig = rows.find((r) => r.file.size > MAX_FILE);

  const submit = () =>
    start(async () => {
      setError("");
      const { links, error } = await uploadLinks(rows.length);
      if (!links) return setError(error ?? "Couldn't start the upload. Try again.");
      for (const [i, r] of rows.entries()) {
        setStep(`Uploading ${i + 1} of ${rows.length}…`);
        const res = await fetch(links[i].url, { method: "PUT", body: r.file, headers: { "Content-Type": "application/octet-stream" } }).catch(() => null);
        if (!res?.ok) {
          setStep("");
          return setError(`${r.file.name} didn't upload. Check your connection and try again.`);
        }
      }
      setStep("Submitting…");
      const res = await uploadBatch(rows.map((r, i) => ({ key: links[i].key, name: r.file.name, sampleId: r.sampleId.trim(), assembly: r.assembly, drugs: r.drugs })));
      setStep("");
      if (res?.error) setError(res.error);
    });

  const row = rows.find((r) => r.key === editing);

  return (
    <div className="pb-24">
      {rows.length === 0 ? (
        <DropZone onFiles={add} big />
      ) : (
        <>
          <div className="panel overflow-x-auto">
            <table className="tbl min-w-[760px]">
              <thead>
                <tr>
                  <th className="pl-4">File</th>
                  <th>Sample ID</th>
                  <th>Genome build</th>
                  <th>Drugs</th>
                  <th><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td className="max-w-[260px] pl-4 align-middle">
                      <p className="truncate font-semibold" title={r.file.name}>{r.file.name}</p>
                      <p className="text-[13px] text-ink-3">{size(r.file.size)}</p>
                    </td>
                    <td className="align-middle">
                      <input
                        className="input h-8 min-w-44"
                        value={r.sampleId}
                        maxLength={64}
                        onChange={(e) => update(r.key, { sampleId: e.target.value })}
                        aria-label={`Sample ID for ${r.file.name}`}
                      />
                    </td>
                    <td className="align-middle">
                      <select
                        className={`input h-8 w-40 ${r.assembly ? "" : "text-ink-3"}`}
                        value={r.assembly}
                        onChange={(e) => update(r.key, { assembly: e.target.value as Build })}
                        aria-label={`Genome build of ${r.file.name}`}
                      >
                        <option value="" disabled>Choose…</option>
                        <option value="hg19">hg19 (GRCh37)</option>
                        <option value="hg38">hg38 (GRCh38)</option>
                      </select>
                    </td>
                    <td className="align-middle">
                      <button type="button" className={`btn btn-sm ${r.drugs.length ? "" : "border-brand text-brand"}`} onClick={() => setEditing(r.key)}>
                        <Pill className="size-3.5" aria-hidden /> {r.drugs.length ? plural(r.drugs.length, "drug") : "Choose drugs"}
                      </button>
                    </td>
                    <td className="pr-4 text-right align-middle">
                      <button type="button" className="btn btn-sm" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label={`Remove ${r.file.name}`}>
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3"><DropZone onFiles={add} /></div>
        </>
      )}

      {row && (
        <DrugDialog
          drugs={drugs}
          row={row}
          samples={rows.length}
          onSave={(ids, everyRow) => {
            setRows((rs) => rs.map((r) => (everyRow || r.key === row.key ? { ...r, drugs: ids } : r)));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper md:left-56">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 md:px-8">
          <p className="tabular-nums">{rows.length ? `${plural(rows.length, "sample")}, ${size(total)}` : "No files added"}</p>
          {error || short || tooBig ? (
            <p role="alert" className="text-sm font-semibold text-bad">
              {error ||
                (short ? (
                  <>
                    You have {plural(canAfford, "credit")}, 1 per report. Remove {rows.length - canAfford}, or{" "}
                    <Link href="/settings#funds" className="underline">buy credits</Link>.
                  </>
                ) : (
                  `${tooBig!.file.name} is over 50 MB. Remove it, or ask us about larger files.`
                ))}
            </p>
          ) : (
            incomplete > 0 && <p className="text-sm text-ink-2">Choose the genome build and drugs for {plural(incomplete, "sample")}.</p>
          )}
          <button className="btn btn-primary ml-auto px-4" disabled={!rows.length || incomplete > 0 || short || !!tooBig || pending} onClick={submit}>
            {pending ? step || "Uploading…" : rows.length ? `Submit batch of ${rows.length}` : "Submit batch"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Click to choose files, or drop them on it (the invisible file input covers the whole zone). */
function DropZone({ onFiles, big }: { onFiles: (files: FileList | null) => void; big?: boolean }) {
  return (
    <label
      className={`relative flex cursor-pointer items-center justify-center gap-3 rounded border-2 border-dashed border-rule bg-paper text-center hover:border-brand hover:bg-brand-soft/40 has-[:focus-visible]:border-brand ${
        big ? "flex-col px-6 py-16" : "px-4 py-4"
      }`}
    >
      {big ? <Upload className="size-8 text-brand" aria-hidden /> : <FilePlus2 className="size-5 text-brand" aria-hidden />}
      <span>
        <span className="font-semibold">
          {big ? "Drop gVCF files here, or " : "Add more files: drop them here, or "}
          <span className="text-brand underline underline-offset-2">choose files</span>
        </span>
        {big && <span className="mt-1 block text-sm text-ink-2">.vcf or .vcf.gz files, up to 50 MB each</span>}
      </span>
      <input
        type="file"
        multiple
        accept={ACCEPT}
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = ""; // so choosing the same file again still counts
        }}
      />
    </label>
  );
}

function DrugDialog({ drugs, row, samples, onSave, onClose }: { drugs: Drug[]; row: Row; samples: number; onSave: (ids: string[], everyRow: boolean) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState(() => new Set(row.drugs));
  const [q, setQ] = useState("");
  const sorted = useMemo(() => [...drugs].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })), [drugs]);
  const shown = sorted.filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase()));
  useEffect(() => dialog.current?.showModal(), []);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <dialog ref={dialog} onClose={onClose} className="m-auto w-[min(640px,calc(100vw-32px))] rounded border border-rule bg-paper p-0 text-ink shadow-xl backdrop:bg-ink/40">
      <div className="border-b border-rule-2 p-5">
        <h2 className="text-lg font-semibold">Drugs for {row.sampleId || row.file.name}</h2>
        <p className="mt-0.5 text-sm text-ink-2">The report gives guidance for the drugs you choose.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="relative w-full sm:w-60">
            <span className="sr-only">Find a drug</span>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <input className="input h-8 pl-8" placeholder="Find a drug" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button type="button" className="btn btn-sm" onClick={() => setPicked(new Set(drugs.map((d) => d.id)))}>Select all</button>
          <button type="button" className="btn btn-sm" onClick={() => setPicked(new Set())}>Clear</button>
          <span className="ml-auto text-sm text-ink-2 tabular-nums">{picked.size} of {drugs.length} chosen</span>
        </div>
      </div>
      <ul className="grid max-h-[50vh] content-start overflow-y-auto p-3 sm:grid-cols-2">
        {shown.map((d) => (
          <li key={d.id}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-wash">
              <input type="checkbox" className="size-4 accent-brand" checked={picked.has(d.id)} onChange={() => toggle(d.id)} />
              <span className="capitalize">{d.name.toLowerCase()}</span>
            </label>
          </li>
        ))}
        {!shown.length && <li className="col-span-full py-8 text-center text-ink-2">No drug matches “{q}”.</li>}
      </ul>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule-2 bg-wash px-5 py-4">
        {samples > 1 && (
          <button type="button" className="btn mr-auto" onClick={() => onSave([...picked], true)} disabled={!picked.size}>
            Use for all {samples} samples
          </button>
        )}
        <button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={() => onSave([...picked], false)} disabled={!picked.size}>Done</button>
      </div>
    </dialog>
  );
}
