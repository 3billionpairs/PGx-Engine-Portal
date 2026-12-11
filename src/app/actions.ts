"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ADMIN, DEFAULT_PASSWORD_DAYS, defaultPasswordExpired } from "@/lib/admin";
import { notify } from "@/lib/notify";
import { adminDb, getLab, userDb, type Lab, type Report, type SignatureSnap } from "@/lib/db";
import { blankDetails, DRUGS, exportToLims, getLimsSample, listLimsSamples, type Assembly, type BasicInfo, type Drug, type LimsListing, type LimsSample } from "@/lib/lims";
import { gstOn, plural } from "@/lib/format";
import { toPdfs } from "@/lib/pdf";
import { pipelineConnected, submitToPipeline } from "@/lib/pipeline";
import { checkoutSigned, createOrder, creditPayment, razorpayKey } from "@/lib/razorpay";
import { reportHtml, savePdf, signedPdf } from "@/lib/report";

export type Result = { error?: string; notice?: string };

const field = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

// ---------- auth ----------

export async function signIn(_: Result, form: FormData): Promise<Result> {
  const email = field(form, "email").toLowerCase();
  // Accounts are made in the admin portal; anyone else is told so instead of "wrong password".
  const { data: lab } = await adminDb().from("labs").select("user_id, must_set_password, password_issued_at").eq("email", email).maybeSingle();
  if (!lab?.user_id) return { error: "This email isn't registered with PGx Engine. Contact us to set up your lab's account." };
  if (defaultPasswordExpired(lab))
    return { error: `Your default password has expired (they last ${DEFAULT_PASSWORD_DAYS} days). Use Forgot password below, or call us, for a new one.` };
  const { error } = await (await userDb()).auth.signInWithPassword({ email, password: String(form.get("password")) });
  if (error?.code === "user_banned") return { error: "This account is closed. Contact us if you need it again." };
  if (error) return { error: error.code === "invalid_credentials" ? "That password is incorrect. Forgot it? Use the link below." : error.message };
  redirect("/"); // getLab() sends a lab still on a default password to /password
}

/** The lab's own password, replacing the admin's default one (first sign-in) or the current one. */
export async function setPassword(_: Result, form: FormData): Promise<Result> {
  const password = String(form.get("password"));
  if (password.length < 10) return { error: "Use at least 10 characters." };
  if (password !== String(form.get("confirm"))) return { error: "The two passwords don't match." };
  const db = await userDb();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: lab } = await db.from("labs").select("id, must_set_password").single();
  if (!lab) redirect("/login?error=no-lab");
  const { error } = await db.auth.updateUser({ password });
  if (error) return { error: error.code === "same_password" ? "Choose a password different from your current one." : error.message };
  if (!lab.must_set_password) return { notice: "Password changed." };
  await adminDb().from("labs").update({ must_set_password: false }).eq("id", lab.id);
  redirect("/");
}

/** "Forgot password": flags the lab for the admin, who issues a new default password. */
export async function requestNewPassword(_: Result, form: FormData): Promise<Result> {
  const email = field(form, "email").toLowerCase();
  // Same answer whether or not the email is registered.
  // A repeat request changes nothing until the admin answers the first, so it can't flood the team.
  const { data: lab } = await adminDb()
    .from("labs")
    .update({ password_help_at: new Date().toISOString() })
    .eq("email", email)
    .is("password_help_at", null)
    .select("id, name")
    .maybeSingle();
  if (lab) {
    const h = await headers();
    const site = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    await notify(`${lab.name} asked for a new password`, [
      `${lab.name} (${email}) used "Forgot password" on the sign-in page.`,
      `Issue a new default password, then share it with them by phone or email: ${site}${ADMIN}/clients/${lab.id}`,
    ]);
  }
  return { notice: "Thanks. We've told the PGx Engine team, and they'll contact you with a new default password." };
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
  if (!pipelineConnected) return { error: "The analysis service isn't connected yet, so batches can't run. Nothing was charged. Contact us." };
  const { data: batchId, error } = await adminDb().rpc("submit_batch", {
    p_lab: lab.id,
    p_user: user.email,
    p_samples: samples.map(({ assembly: _, ...s }) => s),
  });
  if (error?.message === "Insufficient balance")
    return { error: `You don't have enough credits for ${plural(samples.length, "report")}. Buy credits in Settings, or use fewer samples.` };
  if (error?.code === "23505") return { error: taken };
  if (error) return { error: error.message };
  await submitToPipeline(batchId, Object.fromEntries(samples.map((s) => [s.sampleId, s.assembly])));
  redirect(`/batches/${batchId}`);
}

const SAMPLE_ID = /^[\w.-]{1,64}$/;
const BAD_ID = "use up to 64 letters, numbers, dots, dashes or underscores";
const UPLOAD_KEY = /^[0-9a-f-]{36}\/uploads\/[0-9a-f-]{36}$/;
const MAX_FILES = 100;

/**
 * One-time links for the browser to upload gVCFs straight to storage. Vercel refuses requests over
 * 4.5 MB, so the files never pass through the portal; Supabase limits each file (50 MB on Free).
 */
export async function uploadLinks(count: number): Promise<{ links?: { key: string; url: string }[]; error?: string }> {
  const { lab } = await getLab();
  if (!(count >= 1 && count <= MAX_FILES)) return { error: `Upload 1 to ${MAX_FILES} files at a time.` };
  const links = [];
  for (let i = 0; i < count; i++) {
    const key = `${lab.id}/uploads/${crypto.randomUUID()}`;
    const { data, error } = await adminDb().storage.from("reports").createSignedUploadUrl(key);
    if (error) return { error: "Couldn't start the upload. Try again in a minute." };
    links.push({ key, url: data.signedUrl });
  }
  return { links };
}

/** The first bytes of an uploaded file, or null when it isn't there. */
async function firstBytes(key: string) {
  const secret = process.env.SUPABASE_SECRET_KEY!;
  const res = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/reports/${key}`, {
    headers: { apikey: secret, Authorization: `Bearer ${secret}`, Range: "bytes=0-15" },
  });
  // Storage answers the range with just those bytes. (Cancelling the stream instead would hang:
  // Next keeps a copy of every server-side fetch response.)
  return res.ok ? new Uint8Array(await res.arrayBuffer()).subarray(0, 16) : null;
}

export type UploadedSample = { key: string; name: string; sampleId: string; assembly: string; drugs: string[] };

/** A batch of gVCFs the browser has uploaded (uploadLinks): each with its sample ID, genome build and drugs. */
export async function uploadBatch(uploads: UploadedSample[]): Promise<Result> {
  const { user, lab } = await getLab();
  if (!uploads.length) return { error: "Choose at least one gVCF file." };
  if (uploads.length > MAX_FILES) return { error: `Upload up to ${MAX_FILES} files at a time.` };

  const known = new Map(DRUGS.map((d) => [d.id, d]));
  const samples: NewSample[] = [];
  for (const [i, u] of uploads.entries()) {
    const sampleId = String(u.sampleId).trim();
    if (!SAMPLE_ID.test(sampleId)) return { error: `"${sampleId}" can't be a sample ID: ${BAD_ID}.` };
    if (uploads.findIndex((x) => String(x.sampleId).trim() === sampleId) !== i) return { error: `Sample ID ${sampleId} is used twice in this batch.` };
    const assembly = u.assembly;
    if (assembly !== "hg19" && assembly !== "hg38") return { error: `Choose the genome build for ${sampleId}.` };
    const requestedDrugs = (Array.isArray(u.drugs) ? u.drugs : []).flatMap((id) => known.get(String(id)) ?? []);
    if (!requestedDrugs.length) return { error: `Choose at least one drug for ${sampleId}.` };
    // Only this lab's own uploads, and only real VCFs (plain or gzipped).
    if (!UPLOAD_KEY.test(u.key) || !u.key.startsWith(`${lab.id}/`)) return { error: "The upload didn't arrive complete. Try again." };
    const head = await firstBytes(u.key);
    if (!head) return { error: `${u.name} didn't finish uploading. Try again.` };
    if (!(head[0] === 0x1f && head[1] === 0x8b) && !new TextDecoder().decode(head).startsWith("##fileformat=VCF"))
      return { error: `${u.name} isn't a VCF file.` };
    samples.push({ sampleId, assembly, requestedDrugs, source: "upload", gvcfUrl: `upload:${u.key}`, basicInfo: blankDetails(sampleId) });
  }
  // ponytail: if the batch then fails (balance, duplicate ID), these stored files are left unused.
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

// ---------- funds (Razorpay) ----------

export type Checkout = { key: string; order: string; paise: number; email: string; phone: string | null; lab: string };

/** Starts buying `credits`: a Razorpay order for their price plus GST, which the browser then pays. */
export async function startPayment(credits: number): Promise<{ checkout?: Checkout; error?: string }> {
  const { lab, user } = await getLab();
  if (!razorpayKey) return { error: "Online payment isn't available yet. Contact us to buy credits." };
  if (!Number.isInteger(credits) || credits < 1 || credits > 10_000) return { error: "Enter how many credits to buy, as a whole number." };
  const amount = credits * lab.price_per_report;
  const gst = gstOn(amount);
  const paise = Math.round((amount + gst) * 100);
  try {
    const order = await createOrder(paise, { lab: lab.name, email: lab.email, credits: String(credits) });
    const { error } = await adminDb().from("payments").insert({ order_id: order, lab_id: lab.id, amount, gst });
    if (error) throw error;
    return { checkout: { key: razorpayKey, order, paise, email: user.email, phone: lab.phone, lab: lab.name } };
  } catch (e) {
    console.error("startPayment:", e);
    return { error: "We couldn't start the payment. Try again in a minute." };
  }
}

/** The checkout's success callback. Razorpay's webhook does the same, in case the browser closes first. */
export async function confirmPayment(r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }): Promise<Result> {
  await getLab();
  if (!checkoutSigned(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature))
    return { error: "We couldn't confirm this payment. If money left your account, contact us with the payment reference." };
  await creditPayment(r.razorpay_order_id, r.razorpay_payment_id);
  return { notice: "Payment received. Your credits are updated." };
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
