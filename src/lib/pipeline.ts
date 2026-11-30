import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import { strToU8, zipSync } from "fflate";
import { adminDb } from "./db";
import { downloadGvcf, type Assembly, type Drug } from "./lims";
import { notify } from "./notify";

// The pipeline's entry point (Cloud Run). Unset: the mock at the bottom plays the pipeline.
const ENTRY = process.env.PIPELINE_API_URL;
const DATA = "pgx-engine-data"; // the pipeline's storage bucket, where results appear
// ponytail: every lab runs as the pipeline's example lab until labs are set up on its side.
const PIPELINE_LAB = "example-lab";
const RUNS = 3;

/**
 * Sends a new portal batch to the pipeline. The pipeline takes one genome build per batch, so a
 * batch holding hg19 and hg38 samples goes as one pipeline batch per build; the reports stay
 * together in their portal batch. Per sample the pipeline gets only the report's ID, the GVCF and
 * the drug list: no name, age or other patient details (the portal fills those in itself).
 */
export async function submitToPipeline(batchId: string, buildOf: Record<string, Assembly>) {
  const db = adminDb();
  const { data: reports, error } = await db.from("reports").select("id, sample_id").eq("batch_id", batchId);
  if (error) throw error;
  for (const build of new Set(reports.map((r) => buildOf[r.sample_id])))
    await send(db, reports.filter((r) => buildOf[r.sample_id] === build).map((r) => r.id), build);
}

type Run = { id: string; runs: number; assembly: Assembly };

/** A gVCF staff uploaded by hand, kept in our storage. */
async function uploaded(db: SupabaseClient, key: string) {
  const { data, error } = await db.storage.from("reports").download(key);
  if (error) throw error;
  return new Uint8Array(await data.arrayBuffer());
}

/** Sends reports of one build as a new pipeline batch; its ID is where their results will appear. */
async function send(db: SupabaseClient, ids: string[], build: Assembly) {
  const batch = crypto.randomUUID();
  const { data: reports, error } = await db
    .from("reports")
    .update({ pipeline_batch: batch, assembly: build, updated_at: new Date().toISOString() })
    .in("id", ids)
    .select("id, runs, assembly, gvcf_url, requested_drugs")
    .returns<(Run & { gvcf_url: string; requested_drugs: Drug[] })[]>();
  if (error) throw error;
  if (!ENTRY) return;

  let reply: { sampleId: string; workflow_execution?: string; error?: string }[];
  try {
    // The ZIP the entry point expects: <sample ID>/{one VCF, requestedDrugs.json} per sample.
    const zip: Record<string, Record<string, Uint8Array>> = {};
    for (const r of reports) {
      const vcf = r.gvcf_url.startsWith("upload:") ? await uploaded(db, r.gvcf_url.slice(7)) : await downloadGvcf(r.gvcf_url);
      const gz = vcf[0] === 0x1f && vcf[1] === 0x8b;
      zip[r.id] = {
        [`${r.id}.genome.vcf${gz ? ".gz" : ""}`]: vcf,
        "requestedDrugs.json": strToU8(JSON.stringify({ requestedDrugs: r.requested_drugs })),
      };
    }
    const form = new FormData();
    form.set("lab_id", PIPELINE_LAB);
    form.set("batch_id", batch);
    form.set("assembly", build);
    form.set("file", new Blob([zipSync(zip)], { type: "application/zip" }), "batch.zip");
    const res = await fetch(ENTRY, {
      method: "POST",
      body: form,
      headers: { Authorization: `Bearer ${await token("identity")}` },
      signal: AbortSignal.timeout(180_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`refused (HTTP ${res.status}): ${body.error ?? res.statusText}`);
    reply = body.samples ?? [];
  } catch (e) {
    for (const r of reports) await runFailed(db, r, `Couldn't start the run: ${(e as Error).message}`);
    return;
  }
  for (const r of reports) {
    const s = reply.find((x) => x.sampleId === r.id);
    if (!s?.workflow_execution) await runFailed(db, r, `Not started: ${s?.error ?? "missing from the pipeline's reply"}`);
  }
}

/**
 * A run failed. Every error is on our side, so the sample quietly runs again, up to 3 runs in all,
 * and the lab sees it as processing. Only after the 3rd does it fail: that refunds its charge and
 * tells the lab we're working on it.
 */
async function runFailed(db: SupabaseClient, r: Run, error: string) {
  if (r.runs >= RUNS) {
    await db.rpc("fail_report", { p_report: r.id, p_reason: error });
    return alertTeam(db, r, error, "The sample is marked failed, and the lab was refunded and told we're on it.");
  }
  // Claim this run's failure, so two checks running at once can't both re-run it.
  const { data } = await db
    .from("reports")
    .update({ runs: r.runs + 1 })
    .eq("id", r.id)
    .eq("runs", r.runs)
    .eq("status", "processing")
    .select("id");
  if (!data?.length) return;
  await alertTeam(db, r, error, "The portal is running it again; the lab still sees it as processing.");
  await send(db, [r.id], r.assembly);
}

/** Emails the team about a pipeline error. Not for the mock, whose errors are made up. */
async function alertTeam(db: SupabaseClient, r: Run, error: string, outcome: string) {
  if (!ENTRY) return;
  const { data } = await db.from("reports").select("sample_id, pipeline_batch, labs(name)").eq("id", r.id)
    .single<{ sample_id: string; pipeline_batch: string | null; labs: { name: string } }>();
  await notify(`Pipeline error on run ${r.runs} of ${RUNS}: sample ${data?.sample_id}`, [
    `Lab: ${data?.labs.name}`,
    `Sample ID: ${data?.sample_id}`,
    `Report ID (the pipeline's sample ID): ${r.id}`,
    `Pipeline batch: ${data?.pipeline_batch ?? "not started"}`,
    `Run: ${r.runs} of ${RUNS}`,
    `Error: ${error}`,
    "",
    outcome,
  ]);
}

const lastCheck = new Map<string, number>();

/**
 * Picks up finished runs: report.html → the report is ready (its HTML is copied into our
 * storage); error.json → runFailed(). Returns true if anything changed.
 */
export async function checkPipeline(db: SupabaseClient, labId: string): Promise<boolean> {
  if (!ENTRY) return advanceMockPipeline(db, labId);
  // ponytail: runs on page loads, at most every 15 s per lab. Once hosted, a job every minute.
  if (Date.now() - (lastCheck.get(labId) ?? 0) < 15_000) return false;
  lastCheck.set(labId, Date.now());
  try {
    const { data } = await db
      .from("reports")
      .select("id, lab_id, runs, assembly, pipeline_batch")
      .eq("lab_id", labId)
      .eq("status", "processing")
      .not("pipeline_batch", "is", null)
      .returns<(Run & { lab_id: string; pipeline_batch: string })[]>();
    if (!data?.length) return false;
    const auth = { Authorization: `Bearer ${await token("access")}` };
    const read = async (name: string) => {
      const res = await fetch(`https://storage.googleapis.com/storage/v1/b/${DATA}/o/${encodeURIComponent(name)}?alt=media`, { headers: auth });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Pipeline storage answered HTTP ${res.status} for ${name}`);
      return res.text();
    };
    const changed = await Promise.all(
      data.map(async (r) => {
        const result = `${PIPELINE_LAB}/${r.pipeline_batch}/${r.id}/Result/${r.id}`;
        const html = await read(`${result}.report.html`);
        if (html) {
          const key = `${r.lab_id}/${r.id}.report.html`;
          const { error } = await db.storage.from("reports").upload(key, html, { contentType: "text/html", upsert: true });
          if (error) throw error;
          await db
            .from("reports")
            .update({ status: "ready", html_path: key, updated_at: new Date().toISOString() })
            .eq("id", r.id)
            .eq("status", "processing");
          return true;
        }
        const err = await read(`${result}.error.json`);
        if (!err) return false;
        let e: Record<string, string> = {};
        try { e = JSON.parse(err); } catch { /* keep the raw text */ }
        await runFailed(db, r, [e.stage, e.code, e.message, e.detail].filter(Boolean).join(": ") || err.slice(0, 500));
        return true;
      }),
    );
    return changed.some(Boolean);
  } catch (e) {
    console.error("Checking the pipeline failed:", e); // try again on the next check
    return false;
  }
}

// ponytail: borrows the gcloud sign-in of the computer the portal runs on, as the backend's
// submit_batch.py does. Replace once the plan for the portal's access to the pipeline is settled.
const tokens = new Map<string, { value: string; until: number }>();
async function token(kind: "identity" | "access") {
  const cached = tokens.get(kind);
  if (cached && cached.until > Date.now()) return cached.value;
  const value = (await promisify(execFile)("gcloud", ["auth", `print-${kind}-token`])).stdout.trim();
  tokens.set(kind, { value, until: Date.now() + 45 * 60_000 }); // they last an hour
  return value;
}

// ---------- mock, used while PIPELINE_API_URL is unset ----------

// A run "finishes" 10–30 s after it was sent. About 1 sample in 16 errors on its first run only,
// and 1 in 16 on every run, so both the quiet re-run and the final failure stay exercised.
const MOCK_ERROR = "Variant calling stopped unexpectedly (exit code 137).";

async function advanceMockPipeline(db: SupabaseClient, labId: string) {
  const { data } = await db
    .from("reports")
    .select("id, runs, assembly, updated_at")
    .eq("lab_id", labId)
    .eq("status", "processing");

  let changed = false;
  for (const r of data ?? []) {
    const due = 10_000 + (parseInt(r.id.slice(0, 2), 16) % 20) * 1000;
    if (Date.now() - Date.parse(r.updated_at) < due) continue;
    changed = true;
    const h = parseInt(r.id.slice(2, 4), 16) % 16;
    if (h === 0 || (h === 1 && r.runs === 1)) await runFailed(db, r, MOCK_ERROR);
    else
      await db
        .from("reports")
        .update({ status: "ready", updated_at: new Date().toISOString() })
        .eq("id", r.id)
        .eq("status", "processing");
  }
  return changed;
}
