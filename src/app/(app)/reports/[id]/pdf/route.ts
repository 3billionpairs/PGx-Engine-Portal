import { getLab, type Report } from "@/lib/db";
import { signedPdf } from "@/lib/report";

/** A signed report's PDF. ?download=1 saves it instead of opening it. */
export async function GET(req: Request, { params }: RouteContext<"/reports/[id]/pdf">) {
  const { id } = await params;
  const { db } = await getLab();
  const { data: r } = await db.from("reports").select("*").eq("id", id).eq("status", "signed").maybeSingle<Report>();
  if (!r) return new Response("Signed report not found.", { status: 404 });

  const name = `${r.sample_id.replace(/[^\w.-]+/g, "_")}.pdf`;
  const download = new URL(req.url).searchParams.has("download");
  return new Response(Buffer.from(await signedPdf(r)), {
    headers: {
      "content-type": "application/pdf",
      "cache-control": "private, no-store",
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
    },
  });
}
