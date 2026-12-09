"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Result } from "@/app/actions";
import { ADMIN, adminSignIn, adminSignOut, newPassword, requireAdmin } from "@/lib/admin";
import { adminDb } from "@/lib/db";
import { inr } from "@/lib/format";

const field = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const rupees = (v: string) => (v ? Number(v.replace(/[,₹\s]/g, "")) : NaN);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Razorpay fills it in at checkout. Indian numbers, with or without +91.
const PHONE = /^(\+91)?[6-9]\d{9}$/;
const phoneOf = (f: FormData) => field(f, "phone").replace(/[\s()-]/g, "");
const weak = (p: string) => (p.length < 8 ? "Default passwords need at least 8 characters." : null);

export async function signInAdmin(_: Result, form: FormData): Promise<Result> {
  const error = await adminSignIn(String(form.get("password") ?? ""));
  if (error) return { error };
  redirect(ADMIN);
}

export async function signOutAdmin() {
  await adminSignOut();
  redirect(ADMIN);
}

/** A new client: the lab, its account with a default password, and its opening balance. */
export async function addClient(_: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const name = field(form, "name"), email = field(form, "email").toLowerCase(), password = field(form, "password") || newPassword();
  const price = rupees(field(form, "price")), opening = rupees(field(form, "balance") || "0"), phone = phoneOf(form);
  if (!name) return { error: "Enter the lab's name." };
  if (!EMAIL.test(email)) return { error: "Enter a valid email." };
  if (!PHONE.test(phone)) return { error: "Enter a 10-digit mobile number for billing." };
  if (!(price >= 0)) return { error: "Enter the price per report in rupees." };
  if (!(opening >= 0)) return { error: "Enter the opening balance in rupees, or 0." };
  if (weak(password)) return { error: weak(password)! };

  const db = adminDb();
  const { data: lab, error } = await db.from("labs").insert({ name, email, phone, price_per_report: price, must_set_password: true, password_issued_at: new Date().toISOString() }).select("id").single();
  if (error) return { error: error.code === "23505" ? "A client with this email already exists." : error.message };
  // The database's claim_lab trigger links the new account to the lab row just made.
  const { error: account } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (account) {
    await db.from("labs").delete().eq("id", lab.id);
    return { error: `Couldn't create the account: ${account.message}` };
  }
  if (opening > 0) await db.rpc("add_funds", { p_email: email, p_amount: opening, p_note: "Opening balance" });
  revalidatePath(ADMIN);
  return { notice: `${name} is set up. Give the lab its email, ${email}, and the default password ${password}.` };
}

export async function updateClient(labId: string, _: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const name = field(form, "name"), price = rupees(field(form, "price")), phone = phoneOf(form);
  if (!name) return { error: "Enter the lab's name." };
  if (!(price >= 0)) return { error: "Enter the price per report in rupees." };
  if (phone && !PHONE.test(phone)) return { error: "Enter a 10-digit mobile number for billing." };
  const { error } = await adminDb().from("labs").update({ name, price_per_report: price, phone: phone || null }).eq("id", labId);
  if (error) return { error: error.message };
  revalidatePath(ADMIN, "layout");
  return { notice: "Saved. The new price applies to batches submitted from now on." };
}

/** Funds received outside the portal (until online payment is in), or a correction (negative). */
export async function addFunds(labId: string, _: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const amount = rupees(field(form, "amount"));
  if (!amount || !Number.isFinite(amount)) return { error: "Enter an amount in rupees. Use a minus sign for a correction." };
  const db = adminDb();
  const { data: lab } = await db.from("labs").select("email").eq("id", labId).single();
  if (!lab) return { error: "This client no longer exists." };
  const note = field(form, "note") || (amount > 0 ? "Top-up" : "Correction");
  const { data: balance, error } = await db.rpc("add_funds", { p_email: lab.email, p_amount: amount, p_note: note });
  if (error) return { error: error.code === "23514" ? "That would take the balance below zero." : error.message };
  revalidatePath(ADMIN, "layout");
  return { notice: `Done. The balance is now ${inr(balance)}.` };
}

/**
 * Replaces the lab's password with a new default one, which works for 7 days or until the lab
 * chooses its own. Their old password stops working, and any "Forgot password" request is closed.
 */
export async function issuePassword(labId: string, _: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const password = field(form, "password") || newPassword();
  if (weak(password)) return { error: weak(password)! };
  const db = adminDb();
  const { data: lab } = await db.from("labs").select("user_id").eq("id", labId).single();
  if (!lab?.user_id) return { error: "This client has no account." };
  // ponytail: the lab's open sessions stay signed in, but must choose a new password before anything else.
  const { error } = await db.auth.admin.updateUserById(lab.user_id, { password });
  if (error) return { error: error.message };
  await db.from("labs").update({ must_set_password: true, password_issued_at: new Date().toISOString(), password_help_at: null }).eq("id", labId);
  revalidatePath(ADMIN, "layout");
  return { notice: `New default password: ${password}. Share it with the lab by phone or email. It works for 7 days.` };
}

export async function dismissRequest(labId: string) {
  await requireAdmin();
  await adminDb().from("labs").update({ password_help_at: null }).eq("id", labId);
  revalidatePath(ADMIN, "layout");
}
