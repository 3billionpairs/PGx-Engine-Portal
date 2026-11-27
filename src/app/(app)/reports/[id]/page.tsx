import { createHash } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, ChevronLeft, ChevronRight, Download, ExternalLink, Hourglass, TriangleAlert } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { DetailsForm } from "@/components/details-form";
import { ExportButton } from "@/components/batch-actions";
import { SignPanel } from "@/components/signing";
import { NoWrap, StatusPill } from "@/components/ui";
import { adminDb, getLab, type Report, type Signature } from "@/lib/db";
import { fmtDate, fmtDateTime, plural, shown, takingLong } from "@/lib/format";
import { getLimsSample } from "@/lib/lims";
import { reportHtml } from "@/lib/report";

export const metadata = { title: "Review report" };

export default async function ReportDesk({ params }: PageProps<"/reports/[id]">) {
  const { id } = await params;
  const { db, lab } = await getLab();
  const { data: r } = await db.from("reports").select("*, batches(code)").eq("id", id).maybeSingle<Report & { batches: { code: string } }>();
  if (!r) notFound();
  if (r.status === "ready" && r.source === "lims") {
    // Until it's signed, the report shows LIMS's current details, so corrections made in LIMS
    // after the batch was submitted still reach the report.
    try {
      r.patient = (await getLimsSample(lab, r.sample_id)).basicInfo;
      await adminDb().from("reports").update({ patient: r.patient }).eq("lab_id", lab.id).eq("id", r.id).eq("status", "ready");
    } catch {
      // LIMS unreachable: keep the details stored at submission.
    }
  }
  const missing = r.status === "ready" ? (await reportHtml(r)).missing : [];
  const [{ data: siblings }, { data: sigs }] = await Promise.all([
    db.from("reports").select("id, status, source, exported_at").eq("batch_id", r.batch_id).in("status", ["ready", "signed"]).order("sample_id"),
    db.from("signatures").select("*").order("created_at").returns<Signature[]>(),
  ]);

  const list = siblings ?? [];
  const i = list.findIndex((s) => s.id === id);
  const prev = list[i - 1], next = list[i + 1];
  // After signing, go to the next report still waiting in this batch (wrapping round).
  const nextWaiting = [...list.slice(i + 1), ...list.slice(0, Math.max(i, 0))].find((s) => s.status === "ready")?.id ?? null;
  const toExport = list.filter((s) => s.status === "signed" && s.source === "lims" && !s.exported_at).length;
  const { patient: p, specimen: s, order: o } = r.patient;
  const file = `/reports/${r.id}/file`, pdf = `/reports/${r.id}/pdf`;
  const justSigned = r.signed_at && Date.now() - Date.parse(r.signed_at) < 8000;
  // Changes whenever the details do, so the report preview reloads after they're edited.
  const version = createHash("sha1").update(JSON.stringify(r.patient)).digest("hex").slice(0, 8);
  const typing = r.source === "upload" && (r.status === "processing" || r.status === "ready");

  return (
    <div className="flex flex-col md:h-screen">
      <AutoRefresh active={r.status === "processing"} />
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-rule bg-paper px-5 py-3 md:px-6">
        <Link href={`/batches/${r.batch_id}`} className="inline-flex items-center gap-0.5 text-sm font-semibold text-ink-2 hover:text-brand">
          <ChevronLeft className="size-4" aria-hidden /> <NoWrap>{r.batches.code}</NoWrap>
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-lg leading-tight font-bold"><NoWrap>{r.sample_id}</NoWrap></h1>
          <p className="truncate text-[13px] text-ink-2">{p.name || (r.source === "upload" && "Patient details not added yet")}</p>
        </div>
        <StatusPill status={shown(r)} />
        {i >= 0 && (
          <nav className="ml-auto flex items-center gap-1" aria-label="Reports in this batch">
            <span className="mr-2 text-sm text-ink-2 tabular-nums">{i + 1} of {list.length}</span>
            <Link href={prev ? `/reports/${prev.id}` : "#"} aria-disabled={!prev} className={`btn btn-sm ${prev ? "" : "pointer-events-none opacity-40"}`} aria-label="Previous report">
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
            <Link href={next ? `/reports/${next.id}` : "#"} aria-disabled={!next} className={`btn btn-sm ${next ? "" : "pointer-events-none opacity-40"}`} aria-label="Next report">
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </nav>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* The desk: the report exactly as it will print, on its own A4 sheets. */}
        <section className="h-[75vh] min-w-0 flex-1 bg-desk md:h-auto" aria-label="Report">
          {r.status === "ready" || r.status === "signed" ? (
            <iframe key={`${r.signed_at ?? "unsigned"}-${version}`} src={`${file}?v=${version}`} title={`Pharmacogenomic report for ${r.sample_id}`} sandbox="allow-scripts" className="size-full" />
          ) : (
            <div className="grid size-full place-items-center p-8">
              <div className="max-w-md text-center">
                {r.status === "processing" ? (
                  <>
                    <Hourglass className="mx-auto mb-3 size-8 text-info" aria-hidden />
                    <p className="font-semibold">The pipeline is still working on this sample.</p>
                    <p className="mt-1 text-ink-2">
                      {takingLong(r) ? "It's taking longer than usual." : "Samples usually take about 30 minutes."} This page updates on its own when the report is ready.
                    </p>
                  </>
                ) : (
                  <>
                    <TriangleAlert className="mx-auto mb-3 size-8 text-bad" aria-hidden />
                    <p className="font-semibold">An error came up on our side with this sample.</p>
                    <p className="mt-1 text-ink-2">We&apos;re working on it and will resolve it as soon as possible. The charge for this sample has been refunded.</p>
                  </>
                )}
              </div>
            </div>
          )}
        </section>

        <aside className="w-full shrink-0 overflow-y-auto border-rule bg-paper md:w-[360px] md:border-l">
          {r.status === "ready" && (
            <section className="border-b border-rule-2 p-5" aria-labelledby="sign-h">
              <h2 id="sign-h" className="text-base font-bold">Sign this report</h2>
              <p className="mt-0.5 mb-4 text-sm text-ink-2">Your saved signatures go on the report&apos;s signature lines.</p>
              {missing.length > 0 && r.source === "upload" ? (
                <p role="status" className="flex gap-2 rounded bg-warn-soft p-3 text-sm text-warn">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>Fill in the patient details below to sign this report. Still missing: {missing.join(", ")}.</span>
                </p>
              ) : missing.length ? (
                <p role="alert" className="flex gap-2 rounded bg-bad-soft p-3 text-sm text-bad">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>LIMS has no {missing.join(", ")} for this sample, so the report is incomplete. Add it in LIMS, then reload this page.</span>
                </p>
              ) : (
                <SignPanel reportId={r.id} sigs={sigs ?? []} nextId={nextWaiting} />
              )}
            </section>
          )}

          {r.status === "signed" && r.signed_with && (
            <section className="border-b border-rule-2 p-5">
              <div className={`flex items-start gap-3 rounded-lg bg-ok-soft p-3.5 text-ok ${justSigned ? "motion-safe:animate-[stamp_.4s_cubic-bezier(.22,1,.36,1)]" : ""}`}>
                <BadgeCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="text-sm">
                  <p className="font-bold">Signed {fmtDateTime(r.signed_at!)}</p>
                  <p className="mt-0.5 text-ink-2">
                    Approved by {r.signed_with.approved.name}
                    {r.signed_with.analysed && <>, analysed by {r.signed_with.analysed.name}</>}. Signed from {r.signed_by}.
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-ink-2">
                {r.source === "upload"
                  ? "Uploaded by hand, so it isn't sent to LIMS. Download the PDF instead."
                  : r.exported_at ? `Sent to LIMS ${fmtDateTime(r.exported_at)}.` : r.export_error ?? "Not sent to LIMS yet."}
              </p>
              {nextWaiting ? (
                <Link href={`/reports/${nextWaiting}`} className="btn btn-primary mt-3 h-10 w-full">Open next waiting report</Link>
              ) : (
                toExport > 0 && (
                  <div className="mt-3 [&>button]:h-10 [&>button]:w-full">
                    <p className="mb-2 text-sm font-semibold">Nothing left to sign in this batch.</p>
                    <ExportButton batchId={r.batch_id} count={toExport} primary />
                  </div>
                )
              )}
            </section>
          )}

          {r.status === "signed" && (
            <div className="flex gap-2 border-b border-rule-2 px-5 py-4">
              <a href={`${pdf}?download=1`} className="btn btn-sm flex-1"><Download className="size-3.5" aria-hidden /> Download PDF</a>
              <a href={pdf} target="_blank" rel="noopener" className="btn btn-sm flex-1"><ExternalLink className="size-3.5" aria-hidden /> Open PDF</a>
            </div>
          )}

          <section className="p-5" aria-labelledby="pt-h">
            <h2 id="pt-h" className="text-base font-bold">{r.source === "lims" ? "From LIMS" : "Patient details"}</h2>
            {typing ? (
              <>
                <p className="mt-0.5 mb-4 text-sm text-ink-2">This sample was uploaded by hand, so these details aren&apos;t in LIMS. Fill them in before signing.</p>
                <DetailsForm key={r.id} reportId={r.id} details={r.patient} />
              </>
            ) : (
            <dl className="mt-3 grid grid-cols-[112px_1fr] gap-x-3 gap-y-2 text-sm">
              {[
                ["Patient ID", <NoWrap key="m">{p.patientId}</NoWrap>],
                ["Age, sex", `${p.age} y, ${p.sex}`],
                ["Ancestry", p.ancestry],
                ["Specimen", s.type],
                ["Collected", fmtDate(s.collectedDate)],
                ["Received", fmtDate(s.receivedDate)],
                ["Clinician", o.clinician],
                ["Facility", o.facility],
                ["Indication", o.indication],
              ].map(([k, v]) => (
                <div key={String(k)} className="contents">
                  <dt className="text-ink-2">{k}</dt>
                  <dd className="min-w-0 font-semibold break-words">{v}</dd>
                </div>
              ))}
            </dl>
            )}
            <details className="group mt-4 rounded-md border border-rule-2">
              <summary className="cursor-pointer list-none px-3 py-2 text-sm font-semibold marker:hidden hover:bg-wash">
                {plural(r.requested_drugs.length, "drug")} requested
                <ChevronRight className="float-right mt-0.5 size-4 text-ink-3 transition-transform group-open:rotate-90" aria-hidden />
              </summary>
              <ul className="flex flex-wrap gap-1.5 border-t border-rule-2 p-3">
                {r.requested_drugs.map((d) => (
                  <li key={d.id} className="rounded bg-wash px-2 py-0.5 text-[13px] capitalize">{d.name.toLowerCase()}</li>
                ))}
              </ul>
            </details>
          </section>
        </aside>
      </div>
    </div>
  );
}
