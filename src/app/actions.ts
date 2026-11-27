"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb, getLab, userDb, type Lab, type Report, type SignatureSnap } from "@/lib/db";
import { blankDetails, DRUGS, exportToLims, getLimsSample, listLimsSamples, type Assembly, type BasicInfo, type Drug, type LimsListing, type LimsSample } from "@/lib/lims";
import { plural } from "@/lib/format";
import { toPdfs } from "@/lib/pdf";
import { submitToPipeline } from "@/lib/pipeline";
import { reportHtml, savePdf, signedPdf } from "@/lib/report";

export type Result = { error?: string; notice?: string };

const field = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

// ---------- auth ----------

export async function signIn(_: Result, form: FormData): Promise<Result> {
  const db = await userDb();
  const { error } = await db.auth.signInWithPassword({
    email: field(form, "email").toLowerCase(),
    password: String(form.get("password")),
  });
  if (error) return { error: error.code === "invalid_credentials" ? "Email or password is incorrect." : error.message };
  redirect("/");
}

export async function signUp(_: Result, form: FormData): Promise<Result> {
  const email = field(form, "email").toLowerCase();
  const password = String(form.get("password"));
  if (password !== String(form.get("confirm"))) return { error: "The two passwords don't match." };

  const { data: lab, error: lookup } = await adminDb().from("labs").select("user_id").eq("email", email).maybeSingle();
  if (lookup) return { error: "Couldn't check your email right now. Try again in a minute." };
  if (!lab) return { error: "This email isn't registered with PGx Engine. Contact us to onboard your lab." };
  if (lab.user_id) return { error: "An account already exists for this email. Sign in instead." };

  const db = await userDb();
  const { data, error } = await db.auth.signUp({ email, password });
  if (error) return { error: error.message };
  if (!data.session) return { notice: "Account created. Confirm your email from the link we sent, then sign in." };
  redirect("/");
}

export async function signOut() {
  await (await userDb()).auth.signOut();
  redirect("/login");
}

// ---------- LIMS → batch ----------

export type LimsRow = LimsListing & { inBatch: { id: string; code: string } | null };

/** API 1: what's waiting in LIMS, marked where a sample is already in a batch. */
export async function fetchFromLims(): Promise<{ rows?: LimsRow[]; error?: string }> {
  const { db, lab } = await getLab();
  let samples: LimsListing[];
  try {
    samples = await listLimsSamples(lab);
  } catch {
    return { error: "Couldn't reach your LIMS. Try again in a minute; if it keeps failing, contact support." };
  }
  const { data: live } = await db
    .from("reports")
    .select("sample_id, batches(id, code)")
    .neq("status", "failed")
    .in("sample_id", samples.map((s) => s.sampleId))
    .returns<{ sample_id: string; batches: { id: string; code: string } }[]>();
  return {
    rows: samples.map((s) => ({ ...s, inBatch: live?.find((r) => r.sample_id === s.sampleId)?.batches ?? null })),
  };
}

export async function submitBatch(sampleIds: string[]): Promise<Result> {
  const { user, lab } = await getLab();
  const wanted = new Set(sampleIds);
  if (!wanted.size) return { error: "Select at least one sample." };
  // Details come from LIMS (API 2), never from the browser.
  let waiting: LimsListing[], picked: LimsSample[];
  try {
    waiting = (await listLimsSamples(lab)).filter((s) => wanted.has(s.sampleId));
    if (waiting.length !== wanted.size) return { error: "Some selected samples are no longer waiting in LIMS. Refresh the list." };
    picked = await Promise.all(waiting.map((s) => getLimsSample(lab, s.sampleId)));
  } catch {
    return { error: "Couldn't get the sample details from LIMS. Try again in a minute." };
  }

  const build = Object.fromEntries(waiting.map((s) => [s.sampleId, s.assembly]));
  return startBatch(
    lab,
    user,
    picked.map(({ sampleId, gvcfUrl, basicInfo, requestedDrugs }) => ({ sampleId, gvcfUrl, basicInfo, requestedDrugs, assembly: build[sampleId] })),
    "Some of these samples were already submitted. Fetch the list again.",
  );
}

type NewSample = { sampleId: string; gvcfUrl: string; basicInfo: BasicInfo; requestedDrugs: Drug[]; assembly: Assembly; source?: "upload" };

/** Charges the batch, creates its reports and sends them to the pipeline; then opens the batch. */
async function startBatch(lab: Lab, user: { email: string }, samples: NewSample[], taken: string): Promise<Result> {
  const { data: batchId, error } = await adminDb().rpc("submit_batch", {
    p_lab: lab.id,
    p_user: user.email,
    p_samples: samples.map(({ assembly: _, ...s }) => s),
  });
  if (error?.message === "Insufficient balance")
    return { error: `Your balance isn't enough for ${plural(samples.length, "report")}. Add funds in Settings, or use fewer samples.` };
  if (error?.code === "23505") return { error: taken };
  if (error) return { error: error.message };
  await submitToPipeline(batchId, Object.fromEntries(samples.map((s) => [s.sampleId, s.assembly])));
  redirect(`/batches/${batchId}`);
}

const SAMPLE_ID = /^[\w.-]{1,64}$/;
const BAD_ID = "use up to 64 letters, numbers, dots, dashes or underscores";
// ponytail: the whole batch goes in one request, and Vercel refuses requests over 4.5 MB.
// Large gVCFs need uploading straight to storage instead; that waits on the upload-size decision.
const MAX_UPLOAD = 4 * 1024 * 1024;

/** A batch of gVCF files uploaded by hand: each with its sample ID, genome build and drugs. */
export async function uploadBatch(form: FormData): Promise<Result> {
  const { user, lab } = await getLab();
  const files = form.getAll("file").filter((f): f is File => f instanceof File);
  const ids = form.getAll("sampleId").map((v) => String(v).trim());
  const builds = form.getAll("assembly").map(String);
  const drugIds = form.getAll("drugs").map(String);
  if (!files.length) return { error: "Choose at least one gVCF file." };
  if (ids.length !== files.length || builds.length !== files.length || drugIds.length !== files.length)
    return { error: "The form didn't arrive complete. Reload the page and try again." };
  if (files.reduce((n, f) => n + f.size, 0) > MAX_UPLOAD) return { error: "These files are over 4 MB together. Upload fewer at a time." };

  const known = new Map(DRUGS.map((d) => [d.id, d]));
  const checked: (Omit<NewSample, "gvcfUrl" | "basicInfo"> & { bytes: Uint8Array; gz: boolean })[] = [];
  for (const [i, f] of files.entries()) {
    const sampleId = ids[i];
    if (!SAMPLE_ID.test(sampleId)) return { error: `"${sampleId}" can't be a sample ID: ${BAD_ID}.` };
    if (ids.indexOf(sampleId) !== i) return { error: `Sample ID ${sampleId} is used twice in this batch.` };
    const assembly = builds[i];
    if (assembly !== "hg19" && assembly !== "hg38") return { error: `Choose the genome build for ${sampleId}.` };
    let requestedDrugs: Drug[] = [];
    try {
      requestedDrugs = (JSON.parse(drugIds[i]) as string[]).flatMap((id) => known.get(id) ?? []);
    } catch { /* checked below */ }
    if (!requestedDrugs.length) return { error: `Choose at least one drug for ${sampleId}.` };
    const bytes = new Uint8Array(await f.arrayBuffer());
    const gz = bytes[0] === 0x1f && bytes[1] === 0x8b;
    if (!gz && !new TextDecoder().decode(bytes.subarray(0, 16)).startsWith("##fileformat=VCF"))
      return { error: `${f.name} isn't a VCF file.` };
    checked.push({ sampleId, assembly, requestedDrugs, source: "upload", bytes, gz });
  }

  // ponytail: if the batch then fails (balance, duplicate ID), these stored files are left unused.
  const samples: NewSample[] = [];
  for (const { bytes, gz, ...s } of checked) {
    const key = `${lab.id}/uploads/${crypto.randomUUID()}.vcf${gz ? ".gz" : ""}`;
    const { error } = await adminDb().storage.from("reports").upload(key, bytes, { contentType: gz ? "application/gzip" : "text/plain" });
    if (error) return { error: "Couldn't store the files. Try again in a minute." };
    samples.push({ ...s, gvcfUrl: `upload:${key}`, basicInfo: blankDetails(s.sampleId) });
  }
  return startBatch(lab, user, samples, "One of these sample IDs is already in another batch. Change it and try again.");
}

/** Saves the details staff typed for an uploaded sample, which has no LIMS record to read them from. */
export async function saveDetails(reportId: string, _prev: Result | null, form: FormData): Promise<Result> {
  const { db, lab } = await getLab();
  const { data: r } = await db.from("reports").select("source, status").eq("id", reportId).maybeSingle();
  if (r?.source !== "upload" || !["processing", "ready"].includes(r.status)) return { error: "These details can't be changed any more." };
  const v = (k: string) => String(form.get(k) ?? "").trim().slice(0, 200);
  const sampleId = v("sampleId");
  if (!SAMPLE_ID.test(sampleId)) return { error: `Sample ID: ${BAD_ID}.` };
  const patient: BasicInfo = {
    patient: { name: v("name"), patientId: v("patientId"), age: v("age"), sex: v("sex"), ancestry: v("ancestry") },
    specimen: { sampleId, type: v("type"), collectedDate: v("collectedDate"), receivedDate: v("receivedDate"), issuedDate: "" },
    order: { clinician: v("clinician"), facility: v("facility"), indication: v("indication") },
  };
  const { error } = await adminDb()
    .from("reports")
    .update({ sample_id: sampleId, patient })
    .eq("lab_id", lab.id)
    .eq("id", reportId)
    .in("status", ["processing", "ready"]);
  if (error?.code === "23505") return { error: `Sample ID ${sampleId} is already in another batch.` };
  if (error) return { error: error.message };
  revalidatePath(`/reports/${reportId}`);
  return { notice: "Details saved." };
}

// ---------- signing ----------

/** Signs reports: fills in the patient's details and signatures, and freezes each as a PDF. */
export async function signReports(ids: string[], analysedId: string | null, approvedId: string | null): Promise<Result & { signed?: number }> {
  const { db, user, lab } = await getLab();
  const { data: sigs } = await db
    .from("signatures")
    .select("id, role, name, designation, image")
    .in("id", [analysedId, approvedId].filter(Boolean) as string[]);
  const snap = (id: string | null, role: string): SignatureSnap | null => {
    const s = sigs?.find((x) => x.id === id && x.role === role);
    return s ? { name: s.name, designation: s.designation, image: s.image } : null;
  };
  const approved = snap(approvedId, "approved");
  if (!approved) return { error: "Choose who reviewed and approved the report." };
  const signedWith = { analysed: snap(analysedId, "analysed"), approved };

  const { data: reports } = await db.from("reports").select("*").in("id", ids).eq("status", "ready").returns<Report[]>();
  const at = new Date().toISOString();
  const blocked: string[] = [];
  const ok: { r: Report; html: string }[] = [];
  for (const r of reports ?? []) {
    const { html, missing } = await reportHtml(r, { with: signedWith, at });
    if (missing.length) blocked.push(`${r.sample_id} has no ${missing.join(", ")}${r.source === "lims" ? " in LIMS" : ""}`);
    else ok.push({ r, html });
  }

  let signed = 0;
  try {
    const pdfs = ok.length ? await toPdfs(ok.map((o) => o.html)) : [];
    for (const [i, { r }] of ok.entries()) {
      const key = await savePdf(r, pdfs[i]);
      const { data } = await adminDb()
        .from("reports")
        .update({ status: "signed", signed_with: signedWith, signed_by: user.email, signed_at: at, updated_at: at, pdf_path: key })
        .eq("lab_id", lab.id)
        .eq("id", r.id)
        .eq("status", "ready")
        .select("id");
      if (data?.length) signed++;
      else await adminDb().storage.from("reports").remove([key]); // someone else signed it first
    }
  } catch (e) {
    console.error("signing failed", e);
    blocked.push("the PDF couldn't be made. Try again; if it keeps failing, contact support");
  } finally {
    revalidatePath("/", "layout");
  }
  if (blocked.length) return { signed, error: `${signed ? `Signed ${plural(signed, "report")}, but` : "Not signed:"} ${blocked.join("; ")}.` };
  return { signed };
}

// ---------- export ----------

/** API 3: sends a batch's signed, not yet exported PDFs back to LIMS. */
export async function exportBatch(batchId: string): Promise<Result> {
  const { db, lab } = await getLab();
  const { data: reports } = await db
    .from("reports")
    .select("*")
    .eq("batch_id", batchId)
    .eq("status", "signed")
    .eq("source", "lims") // uploaded samples have no LIMS record to send them to
    .is("exported_at", null)
    .returns<Report[]>();
  let failed = 0;
  for (const r of reports ?? []) {
    const mark = (fields: Partial<Report>) => adminDb().from("reports").update(fields).eq("lab_id", lab.id).eq("id", r.id);
    try {
      await exportToLims(lab, r.sample_id, await signedPdf(r));
      await mark({ exported_at: new Date().toISOString(), export_error: null });
    } catch (e) {
      failed++;
      console.error("export failed", r.sample_id, e);
      await mark({ export_error: "LIMS didn't accept the report. Try exporting again." });
    }
  }
  revalidatePath("/", "layout");
  if (failed) return { error: `${plural(failed, "report")} couldn't be exported. Try again.` };
  return { notice: `Exported ${plural(reports?.length ?? 0, "report")} to LIMS.` };
}

// ---------- signatures ----------

export async function saveSignature(_: Result, form: FormData): Promise<Result> {
  const { lab } = await getLab();
  const role = field(form, "role");
  const name = field(form, "name");
  const image = field(form, "image");
  if (role !== "analysed" && role !== "approved") return { error: "Choose which line this signature is for." };
  if (!name) return { error: "Enter the signer's name as it should print on reports." };
  if (!image.startsWith("data:image/png;base64,")) return { error: "Draw or upload the signature first." };
  if (image.length > 400_000) return { error: "That image is too large. Use one under 300 KB." };

  const db = adminDb();
  const { count } = await db
    .from("signatures")
    .select("id", { count: "exact", head: true })
    .eq("lab_id", lab.id)
    .eq("role", role)
    .eq("is_default", true);
  const { error } = await db
    .from("signatures")
    .insert({ lab_id: lab.id, role, name, designation: field(form, "designation"), image, is_default: !count });
  if (error) return { error: error.message };
  revalidatePath("/signatures");
  return { notice: `Saved ${name}'s signature.` };
}

export async function makeDefaultSignature(id: string) {
  const { lab } = await getLab();
  const db = adminDb();
  const { data: s } = await db.from("signatures").select("role").eq("id", id).eq("lab_id", lab.id).single();
  if (!s) return;
  await db.from("signatures").update({ is_default: false }).eq("lab_id", lab.id).eq("role", s.role);
  await db.from("signatures").update({ is_default: true }).eq("id", id).eq("lab_id", lab.id);
  revalidatePath("/signatures");
}

export async function deleteSignature(id: string) {
  const { lab } = await getLab();
  await adminDb().from("signatures").delete().eq("id", id).eq("lab_id", lab.id);
  revalidatePath("/signatures");
}
