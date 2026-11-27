import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, PenLine, TriangleAlert } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { ExportButton } from "@/components/batch-actions";
import { Body, NoWrap, PageHeader, StatusPill } from "@/components/ui";
import { getLab, type BatchSummary, type Report } from "@/lib/db";
import { fmtDateTime, plural, shown, takingLong } from "@/lib/format";

export const metadata = { title: "Batch" };

export default async function BatchPage({ params }: PageProps<"/batches/[id]">) {
  const { id } = await params;
  const { db } = await getLab();
  const [{ data: b }, { data: reports }] = await Promise.all([
    db.from("batch_summary").select("*").eq("id", id).maybeSingle<BatchSummary>(),
    db.from("reports").select("id, sample_id, requested_drugs, status, failure_reason, signed_at, exported_at, export_error, created_at").eq("batch_id", id).order("sample_id").returns<Report[]>(),
  ]);
  if (!b || !reports) notFound();

  const ready = reports.filter((r) => r.status === "ready");
  const failed = reports.filter((r) => r.status === "failed");

  return (
    <>
      <AutoRefresh active={b.processing > 0} />
      <PageHeader
        back={{ href: "/batches", label: "Batches" }}
        title={<>Batch <NoWrap>{b.code}</NoWrap></>}
        lead={`${plural(b.total, "sample")}, submitted ${fmtDateTime(b.created_at)} by ${b.created_by}.`}
        actions={
          <>
            {b.signed > 0 && (
              <a href={`/batches/${b.id}/download`} className="btn"><Download className="size-4" aria-hidden /> Download {plural(b.signed, "PDF")}</a>
            )}
            {b.to_export > 0 && <ExportButton batchId={b.id} count={b.to_export} primary={!ready.length} />}
          </>
        }
      />
      <Body>
        {failed.length > 0 && (
          <p role="alert" className="mb-4 flex gap-2 rounded bg-bad-soft p-3 text-sm text-bad">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              An error came up on our side with {failed.length === 1 ? "sample" : "samples"} {failed.map((r) => r.sample_id).join(", ")}. We&apos;re working on it and
              will resolve it as soon as possible. The charge for {failed.length === 1 ? "it" : "them"} has been refunded.
            </span>
          </p>
        )}
        <div className="panel overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Sample</th>
                <th>Drugs</th>
                <th className="w-[40%]">Status</th>
                <th><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold"><NoWrap>{r.sample_id}</NoWrap></td>
                  <td className="tabular-nums">{r.requested_drugs.length}</td>
                  <td>
                    <StatusPill status={shown(r)} />
                    {r.status === "failed" && <p className="mt-0.5 max-w-[60ch] text-[13px] text-ink-2">We&apos;re working on it. Refunded.</p>}
                    {takingLong(r) && <p className="mt-0.5 text-[13px] text-ink-2">Taking longer than usual</p>}
                    {r.status === "signed" && (
                      <p className="mt-0.5 max-w-[60ch] text-[13px] text-ink-2">
                        {r.exported_at ? `Sent to LIMS ${fmtDateTime(r.exported_at)}` : r.export_error ?? `Signed ${fmtDateTime(r.signed_at!)}`}
                      </p>
                    )}
                  </td>
                  <td className="text-right">
                    {r.status === "ready" && <Link href={`/reports/${r.id}`} className="row-link btn btn-sm"><PenLine className="size-3.5" aria-hidden /> Review and sign</Link>}
                    {r.status === "signed" && <Link href={`/reports/${r.id}`} className="row-link btn btn-sm">View report</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Body>
    </>
  );
}
