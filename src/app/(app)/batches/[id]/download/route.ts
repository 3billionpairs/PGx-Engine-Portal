import { zipSync } from "fflate";
import { getLab, type Report } from "@/lib/db";
import { signedPdf } from "@/lib/report";

const safe = (s: string) => s.replace(/[^\w.-]+/g, "_");

/** All signed report PDFs in a batch as one zip, named by sample ID. */
export async function GET(_: Request, { params }: RouteContext<"/batches/[id]/download">) {
  const { id } = await params;
  const { db } = await getLab();
  const [{ data: batch }, { data: reports }] = await Promise.all([
    db.from("batches").select("code").eq("id", id).maybeSingle(),
    db.from("reports").select("*").eq("batch_id", id).eq("status", "signed").returns<Report[]>(),
  ]);
  if (!batch || !reports?.length) return new Response("No signed reports in this batch yet.", { status: 404 });

  const files: Record<string, Uint8Array> = {};
  for (const r of reports) files[`${safe(r.sample_id)}.pdf`] = await signedPdf(r);

  return new Response(Buffer.from(zipSync(files)), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${batch.code}_signed_reports.zip"`,
    },
  });
}
