"use client";

import { useState, useTransition } from "react";
import { Upload } from "lucide-react";
import { exportBatch } from "@/app/actions";

/** Sends the batch's signed PDFs that LIMS doesn't have yet back to LIMS. */
export function ExportButton({ batchId, count, primary }: { batchId: string; count: number; primary?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <>
      <button className={`btn ${primary ? "btn-primary" : ""}`} disabled={pending} onClick={() => start(async () => setError((await exportBatch(batchId)).error ?? ""))}>
        <Upload className="size-4" aria-hidden /> {pending ? "Exporting…" : `Export ${count} to LIMS`}
      </button>
      {error && <p role="alert" className="basis-full text-right text-sm font-semibold text-bad">{error}</p>}
    </>
  );
}
