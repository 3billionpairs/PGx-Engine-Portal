import Link from "next/link";
import { FileText, Search } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Body, Empty, NoWrap, PageHeader, StatusPill } from "@/components/ui";
import { getLab, type Report, type Status } from "@/lib/db";
import { fmtDate, fmtDateTime, shown } from "@/lib/format";

export const metadata = { title: "Reports" };

const TABS: { key: Status | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "ready", label: "Awaiting signature" },
  { key: "signed", label: "Signed" },
  { key: "processing", label: "Processing" },
  { key: "failed", label: "Failed" },
];

export default async function Reports({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const status = TABS.some((t) => t.key === sp.status) ? (sp.status as Status | "all") : "all";
  // Only characters that can't change the meaning of the PostgREST filter.
  const q = String(sp.q ?? "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim();
  const { db } = await getLab();

  let query = db.from("reports")
    .select("id, sample_id, patient, status, exported_at, export_error, updated_at, batch_id, batches(code)")
    .order("updated_at", { ascending: false })
    .limit(200); // ponytail: newest 200 matches, add paging when labs need deeper history
  if (status !== "all") query = query.eq("status", status);
  if (q) query = query.ilike("sample_id", `%${q}%`);

  const { data: reports } = await query.returns<(Report & { batches: { code: string } })[]>();
  const href = (s: string) => `/reports?${new URLSearchParams({ ...(s !== "all" && { status: s }), ...(q && { q }) })}`;

  return (
    <>
      <AutoRefresh active={reports?.some((r) => r.status === "processing") ?? false} />
      <PageHeader title="Reports" />
      <Body className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <nav className="flex flex-wrap gap-x-5 gap-y-1 border-b border-rule" aria-label="Filter by status">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={href(t.key)}
                aria-current={status === t.key ? "page" : undefined}
                className="-mb-px border-b-2 border-transparent pb-2 text-ink-2 hover:text-ink aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-ink"
              >
                {t.label}
              </Link>
            ))}
          </nav>
          <form className="relative ml-auto w-full sm:w-72" action="/reports">
            {status !== "all" && <input type="hidden" name="status" value={status} />}
            <label htmlFor="q" className="sr-only">Search reports</label>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <input id="q" name="q" defaultValue={q} className="input h-8 pl-8" placeholder="Search by sample ID" />
          </form>
        </div>

        {reports?.length ? (
          <div className="panel overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Sample</th>
                  <th>Batch</th>
                  <th>Collected</th>
                  <th>Status</th>
                  <th>Last update</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => {
                  const openable = r.status === "ready" || r.status === "signed";
                  return (
                    <tr key={r.id}>
                      <td>
                        {openable ? (
                          <Link href={`/reports/${r.id}`} className="row-link link font-semibold"><NoWrap>{r.sample_id}</NoWrap></Link>
                        ) : (
                          <span className="font-semibold"><NoWrap>{r.sample_id}</NoWrap></span>
                        )}
                      </td>
                      <td><Link href={`/batches/${r.batch_id}`} className="link"><NoWrap>{r.batches.code}</NoWrap></Link></td>
                      <td className="whitespace-nowrap">{fmtDate(r.patient.specimen.collectedDate)}</td>
                      <td><StatusPill status={shown(r)} /></td>
                      <td className="whitespace-nowrap text-ink-2">{fmtDateTime(r.updated_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon={<FileText className="size-6" aria-hidden />} title={q ? `No reports match “${q}”` : "No reports here yet"}>
            {q ? <p>Check the sample ID and try again.</p> : <p>Reports appear as soon as you submit a batch.</p>}
          </Empty>
        )}
      </Body>
    </>
  );
}
