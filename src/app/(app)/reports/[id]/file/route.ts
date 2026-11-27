import { getLab, type Report } from "@/lib/db";
import { forScreen, reportHtml } from "@/lib/report";

/** The report as shown on the review screen: patient details filled in, signed if it has been. */
export async function GET(_: Request, { params }: RouteContext<"/reports/[id]/file">) {
  const { id } = await params;
  const { db } = await getLab();
  const { data: r } = await db.from("reports").select("*").eq("id", id).in("status", ["ready", "signed"]).maybeSingle<Report>();
  if (!r) return new Response("Report not found.", { status: 404 });

  return new Response(forScreen((await reportHtml(r)).html), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      // The report's own script runs isolated from the portal, even when opened in its own tab.
      "content-security-policy": "sandbox allow-scripts allow-modals allow-popups",
    },
  });
}
