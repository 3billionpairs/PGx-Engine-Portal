import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { BatchTable } from "@/components/batch-table";
import { Body, NoWrap, PageHeader } from "@/components/ui";
import { getLab, type BatchSummary, type Report } from "@/lib/db";
import { fmtDateTime, plural } from "@/lib/format";

export const metadata = { title: "Overview" };

export default async function Overview() {
  const { db } = await getLab();
  const [waiting, processing, batches] = await Promise.all([
    db.from("reports").select("id, sample_id, updated_at, batches(code)", { count: "exact" })
      .eq("status", "ready").order("updated_at").limit(8)
      .returns<(Pick<Report, "id" | "sample_id" | "updated_at"> & { batches: { code: string } })[]>(),
    db.from("reports").select("id", { count: "exact", head: true }).eq("status", "processing"),
    db.from("batch_summary").select("*").order("created_at", { ascending: false }).limit(5).returns<BatchSummary[]>(),
  ]);
  const n = waiting.count ?? 0;
  const inPipeline = processing.count ?? 0;

  // A lab that hasn't submitted anything yet sees one thing to do.
  if (!batches.data?.length)
    return (
      <>
        <PageHeader title="Overview" />
        <Body>
          <div className="flex flex-col items-center rounded border border-dashed border-rule px-6 py-14 text-center">
            <Layers className="mb-2 size-6 text-ink-3" aria-hidden />
            <p className="font-semibold">No batches yet</p>
            <p className="mt-1 text-ink-2">Choose samples from your LIMS to run your first batch.</p>
            <Link href="/batches/new" className="btn btn-primary mt-4"><Plus className="size-4" aria-hidden /> New batch</Link>
          </div>
        </Body>
      </>
    );

  return (
    <>
      <AutoRefresh active={inPipeline > 0} />
      <PageHeader
        title="Overview"
        lead={inPipeline > 0 ? `${plural(inPipeline, "sample is", "samples are")} in the pipeline.` : undefined}
      />
      <Body className="space-y-8">
        <section aria-labelledby="queue">
          <h2 id="queue" className="mb-2 text-base font-semibold">
            Waiting for your signature {n > 0 && <span className="font-normal text-ink-2">({n})</span>}
          </h2>
          {n > 0 ? (
            <div className="panel overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr><th>Sample</th><th>Batch</th><th>Ready since</th></tr>
                </thead>
                <tbody>
                  {waiting.data!.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`/reports/${r.id}`} className="row-link link font-semibold"><NoWrap>{r.sample_id}</NoWrap></Link></td>
                      <td><NoWrap>{r.batches.code}</NoWrap></td>
                      <td className="whitespace-nowrap text-ink-2">{fmtDateTime(r.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-ink-2">Nothing to sign right now.</p>
          )}
          {n > waiting.data!.length && (
            <Link href="/reports?status=ready" className="link mt-2 inline-block text-sm">See all {n}</Link>
          )}
        </section>

        <section aria-labelledby="recent">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="recent" className="text-base font-semibold">Recent batches</h2>
            <Link href="/batches" className="link text-sm">All batches</Link>
          </div>
          <BatchTable batches={batches.data} />
        </section>
      </Body>
    </>
  );
}
