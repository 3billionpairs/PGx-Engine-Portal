import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { checkPipeline } from "./pipeline";
import type { BasicInfo, Drug } from "./lims";

export type Lab = {
  id: string; email: string; name: string; price_per_report: number; balance: number;
  must_set_password: boolean; phone: string | null;
};
export type Status = "processing" | "ready" | "signed" | "failed";
export type SignatureSnap = { name: string; designation: string; image: string };
export type Signature = SignatureSnap & { id: string; role: "analysed" | "approved"; is_default: boolean };
export type Report = {
  id: string; lab_id: string; batch_id: string; sample_id: string; patient: BasicInfo; requested_drugs: Drug[];
  gvcf_url: string; status: Status; failure_reason: string | null;
  signed_with: { analysed: SignatureSnap | null; approved: SignatureSnap } | null;
  signed_by: string | null; signed_at: string | null; pdf_path: string | null; html_path: string | null;
  source: "lims" | "upload";
  exported_at: string | null; export_error: string | null; created_at: string; updated_at: string;
};
export type BatchSummary = {
  id: string; code: string; price_per_report: number; created_by: string; created_at: string;
  total: number; processing: number; ready: number; signed: number; failed: number; exported: number;
  to_export: number; // signed LIMS samples not sent back yet (uploaded ones never are)
};

const URL = process.env.SUPABASE_URL!;

/** Supabase client acting as the signed-in user (RLS applies: own lab's rows, read-only). */
export async function userDb() {
  const store = await cookies();
  return createServerClient(URL, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only. proxy.ts refreshes the session.
        }
      },
    },
  });
}

/** Secret-key client for writes. Server only; always scope queries by lab_id. */
export const adminDb = () =>
  createClient(URL, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

/**
 * The signed-in user and their lab. Redirects to /login when there is none, and to /password
 * while the lab is still on a default password from the admin.
 */
export const getLab = cache(async () => {
  const db = await userDb();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const readLab = () =>
    db.from("labs").select("id, email, name, price_per_report, balance, must_set_password, phone").single<Lab>();
  let { data: lab } = await readLab();
  if (!lab) redirect("/login?error=no-lab");
  if (lab.must_set_password) redirect("/password");
  if (await checkPipeline(adminDb(), lab.id)) ({ data: lab } = await readLab()); // refunds change the balance
  return { db, user: { id: user.id, email: user.email! }, lab: lab! };
});
