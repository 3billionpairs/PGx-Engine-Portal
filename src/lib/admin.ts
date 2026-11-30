import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { adminDb } from "./db";

// The admin portal lives at this address, linked from nowhere. Its password (ADMIN_PASSWORD) is
// what protects it; without the variable the portal stays shut.
export const ADMIN = "/ops-pgx-3bp";
const COOKIE = "pgx_admin";
const HOURS = 8;
const TRIES = 5; // wrong passwords from one address within LOCK_MIN minutes lock it out
const LOCK_MIN = 15;

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
// Changing ADMIN_PASSWORD signs every admin out.
const sign = (expires: string) =>
  createHmac("sha256", `${process.env.SUPABASE_SECRET_KEY}|${process.env.ADMIN_PASSWORD}`).update(expires).digest("hex");

export async function isAdmin() {
  const [expires, sig] = (await cookies()).get(COOKIE)?.value.split(".") ?? [];
  return !!process.env.ADMIN_PASSWORD && !!sig && Number(expires) > Date.now() && same(sig, sign(expires));
}

/** First line of every admin page and action: server actions can be called by anyone. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect(ADMIN);
}

/** Checks the admin password; returns an error to show, or signs the admin in. */
export async function adminSignIn(password: string): Promise<string | null> {
  if (!process.env.ADMIN_PASSWORD) return "The admin portal isn't set up (ADMIN_PASSWORD).";
  // Vercel sets x-forwarded-for to the visitor's address itself, so it can't be faked there.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const db = adminDb();
  const since = new Date(Date.now() - LOCK_MIN * 60_000).toISOString();
  const { count } = await db.from("admin_attempts").select("*", { count: "exact", head: true }).eq("ip", ip).gte("at", since);
  if ((count ?? 0) >= TRIES) return `Too many wrong passwords. Try again in ${LOCK_MIN} minutes.`;
  if (!same(password, process.env.ADMIN_PASSWORD)) {
    await db.from("admin_attempts").insert({ ip });
    await db.from("admin_attempts").delete().lt("at", new Date(Date.now() - 86_400_000).toISOString());
    return "That password is incorrect.";
  }
  const expires = String(Date.now() + HOURS * 3_600_000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: ADMIN, maxAge: HOURS * 3600,
  });
  return null;
}

export async function adminSignOut() {
  (await cookies()).delete({ name: COOKIE, path: ADMIN });
}

const CHARS = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o, 1/l/i: easy to read out on the phone
/** A default password for a lab, like "k7rm-pq3x-hn2d". */
export const newPassword = () =>
  [...randomBytes(12)].map((b, i) => (i && i % 4 === 0 ? "-" : "") + CHARS[b % CHARS.length]).join("");

type Account = { is_demo: boolean; must_set_password: boolean; password_issued_at: string | null };

/** A default password works for 7 days, or until the lab chooses its own. */
export const DEFAULT_PASSWORD_DAYS = 7;
export const defaultPasswordExpired = (c: Account) =>
  c.must_set_password && !!c.password_issued_at && Date.parse(c.password_issued_at) < Date.now() - DEFAULT_PASSWORD_DAYS * 86_400_000;

/** How far a client's account has got, for the admin's lists. */
export function clientStatus(c: Account, lastSignIn?: string | null) {
  if (c.is_demo) return "Test account";
  if (defaultPasswordExpired(c)) return "Default password expired";
  if (c.must_set_password) return lastSignIn ? "On a default password" : "Waiting for first sign-in";
  return "Active";
}
