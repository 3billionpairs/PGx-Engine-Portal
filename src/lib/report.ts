import { readFile } from "node:fs/promises";
import path from "node:path";
import { adminDb, type Report, type SignatureSnap } from "./db";
import type { Drug } from "./lims";
import { fmtDate, fmtDateTime } from "./format";
import { toPdfs } from "./pdf";

type Signed = NonNullable<Report["signed_with"]>;

/**
 * The report as people see it: the pipeline's HTML with the patient's LIMS details filled into
 * its placeholders, and the signatures stamped on once signed (or while signing).
 * `missing` names the placeholders LIMS had no value for; such a report can't be signed.
 */
export async function reportHtml(r: Report, signing?: { with: Signed; at: string }) {
  const raw = await pipelineHtml(r);
  const at = signing?.at ?? r.signed_at;
  const missing = new Set<string>();
  const fill = (h: string) =>
    h.replace(FIELD, (m, key: string) => {
      const v = fieldValue(r, key, at);
      if (!v) {
        if (!REQUIRED.has(key.split(".").pop()!)) return "—";
        missing.add(fieldName(key));
        return m;
      }
      return esc(v);
    });
  let html = editFlow(fill(raw), fill);
  const sigs = signing?.with ?? r.signed_with;
  if (sigs) html = stamp(html, [sigs.analysed, sigs.approved], at!);
  return { html, missing: [...missing] };
}

/** The HTML the pipeline made for this sample (copied into our storage when it finished). */
async function pipelineHtml(r: Report) {
  // Reports made before the real pipeline was connected show the bundled sample report.
  if (!r.html_path) return onlyDrugs(await readFile(path.join(process.cwd(), "src/lib/mock/sample-report.html"), "utf8"), r.requested_drugs);
  const { data, error } = await adminDb().storage.from("reports").download(r.html_path);
  if (error) throw error;
  return data.text();
}

/**
 * The bundled sample covers all 65 drugs; keep only the requested ones, as the pipeline does.
 * A drug's blocks run from its heading (<div class="dh" id="d-pa…">) to <div class="dend">.
 */
function onlyDrugs(html: string, drugs: Drug[]) {
  const want = new Set(drugs.map((d) => `d-${d.id.toLowerCase()}`));
  return html.replace(FLOW, (_, open: string, json: string, close: string) => {
    const flow = JSON.parse(json) as { sections: { id: string; sub?: { id: string }[]; items: { html: string }[] }[] };
    const sec = flow.sections.find((s) => s.id === "drugs")!;
    sec.sub = sec.sub?.filter((d) => want.has(d.id)); // its contents entries
    for (const g of flow.sections.find((s) => s.id === "genotype")!.items) // "Used for <a href=#d-…>" links
      g.html = g.html
        .replace(/<a href="#(d-[^"]+)">[^<]*<\/a>/g, (a, id: string) => (want.has(id) ? a : ""))
        .replace('<span class="used">Used for </span>', "");
    let keep = true;
    sec.items = sec.items.filter(({ html }) => {
      const id = html.match(/^<div class="dh" id="([^"]+)"/)?.[1];
      if (id) keep = want.has(id);
      const k = keep;
      if (html.startsWith('<div class="dend"')) keep = true;
      return k;
    });
    return open + JSON.stringify(flow).replace(/</g, "\\u003c") + close;
  });
}

// Details a report can't be signed without; any other empty one prints as "—".
const REQUIRED = new Set(["name", "sampleId"]);

// A detail the pipeline left for us, e.g. <span class="phd">[name]</span> or
// <span class="phd">[basicInfo.specimen.issuedDate]</span>.
const FIELD = /<span class="phd">\[([\w.]+)\]<\/span>/g;

/** "age" or "basicInfo.patient.age" → that value in the LIMS details. Dates print as in the portal. */
function fieldValue(r: Report, key: string, signedAt: string | null) {
  const name = key.split(".").pop()!; // the names are unique across patient, specimen and order
  if (name === "issuedDate") return fmtDate(signedAt ?? new Date().toISOString()); // the day it's signed
  const v = Object.values(r.patient as Record<string, Record<string, unknown>>).find((g) => g?.[name] != null)?.[name];
  if ((typeof v !== "string" && typeof v !== "number") || !String(v).trim()) return "";
  return name.endsWith("Date") ? fmtDate(String(v)) : String(v).trim();
}
export const fieldName = (key: string) => key.split(".").pop()!.replace(/([A-Z])/g, " $1").toLowerCase();

/** Applies fn to every string in the report's layout JSON, where its blocks and page headers live. */
const FLOW = /(<script type="application\/json" id="report-flow">)([\s\S]*?)(<\/script>)/;
const editFlow = (html: string, fn: (s: string) => string) =>
  html.replace(
    FLOW,
    (_, open: string, json: string, close: string) =>
      open + JSON.stringify(JSON.parse(json, (_k, v) => (typeof v === "string" ? fn(v) : v))).replace(/</g, "\\u003c") + close,
  );

const esc = (s: string) => s.replace(/[&<>"'\\]/g, (c) => `&#${c.charCodeAt(0)};`);
// A signature line in the report: line, name, role (+ optional "<br>Lab name").
const SLOT =
  /<div class="line">\[e-signature\]<\/div><span class="who">[^<]*<\/span><span class="role">[^<]*((?:<br>[^<]*)?)<\/span>/g;

/** Signature lines appear in order: Analysed by, Approved by. */
function stamp(html: string, sigs: (SignatureSnap | null)[], signedAt: string) {
  const when = fmtDateTime(signedAt);
  let slot = 0;
  const out = editFlow(html, (h) =>
    h.replace(SLOT, (m: string, lab: string) => {
      const s = sigs[slot++];
      if (!s) return m.replace("[e-signature]", "");
      return (
        `<div class="line" style="height:auto;min-height:30px"><img src="${s.image}" alt="Signature of ${esc(s.name)}" style="height:40px;max-width:100%;display:block"></div>` +
        `<span class="who">${esc(s.name)}</span><span class="role">${esc(s.designation)}${lab}<br>Signed electronically ${when}</span>`
      );
    }),
  );
  if (!slot) throw new Error("Report has no signature lines to stamp");
  return out;
}

// The portal's scrollbars, for the report shown inside it (not part of the PDF).
const SCROLLBARS = `<style>::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-track,::-webkit-scrollbar-corner{background:transparent}::-webkit-scrollbar-thumb{background:#c3c9d1 padding-box;border:2px solid transparent;border-radius:8px}::-webkit-scrollbar-thumb:hover{background-color:#98a1ad}@supports not selector(::-webkit-scrollbar){*{scrollbar-width:thin;scrollbar-color:#c3c9d1 transparent}}</style>`;
export const forScreen = (html: string) => html.replace("</head>", `${SCROLLBARS}</head>`);

// ---------- the signed PDF ----------

/** Keeps a signed report's PDF in private storage; returns where. */
export async function savePdf(r: Pick<Report, "id" | "lab_id">, pdf: Uint8Array) {
  const key = `${r.lab_id}/${r.id}-${Date.now()}.pdf`;
  const { error } = await adminDb().storage.from("reports").upload(key, pdf, { contentType: "application/pdf" });
  if (error) throw error;
  return key;
}

/** The PDF made when the report was signed; Download and Export both send exactly this file. */
export async function signedPdf(r: Report): Promise<Uint8Array> {
  if (!r.pdf_path) {
    // Signed before the portal kept PDFs: make it once, from the signatures stored at signing.
    const [pdf] = await toPdfs([(await reportHtml(r)).html]);
    const key = await savePdf(r, pdf);
    await adminDb().from("reports").update({ pdf_path: key }).eq("id", r.id).is("pdf_path", null);
    return pdf;
  }
  const { data, error } = await adminDb().storage.from("reports").download(r.pdf_path);
  if (error) throw error;
  return new Uint8Array(await data.arrayBuffer());
}
