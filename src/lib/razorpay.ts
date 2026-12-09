import { createHmac, timingSafeEqual } from "node:crypto";
import { adminDb } from "./db";
import { inr, inrExact } from "./format";
import { notify } from "./notify";

// Razorpay keys: Dashboard → Account & Settings → API Keys (rzp_test_… while testing).
// Without them, Settings says online payment isn't available yet.
const KEY_ID = process.env.RAZORPAY_KEY_ID ?? "";
const SECRET = process.env.RAZORPAY_KEY_SECRET ?? "";
export const razorpayKey = KEY_ID && SECRET ? KEY_ID : null;

/** A Razorpay order for `paise`, which the browser's checkout then pays. */
export async function createOrder(paise: number, notes: Record<string, string>) {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${KEY_ID}:${SECRET}`).toString("base64")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: paise, currency: "INR", notes }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Razorpay order refused (HTTP ${res.status}): ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

/** Razorpay signs with HMAC-SHA256: the checkout result with the key secret, webhooks with the webhook secret. */
export function validSignature(payload: string, signature: string, secret: string) {
  const want = Buffer.from(createHmac("sha256", secret).update(payload).digest("hex"));
  const got = Buffer.from(signature);
  return secret !== "" && want.length === got.length && timingSafeEqual(want, got);
}
export const checkoutSigned = (order: string, payment: string, signature: string) =>
  validSignature(`${order}|${payment}`, signature, SECRET);

/** Credits a paid order to its lab, once, and tells the team. Returns the amount, or null if already credited. */
export async function creditPayment(order: string, payment: string) {
  const db = adminDb();
  const { data: amount, error } = await db.rpc("payment_received", { p_order: order, p_payment: payment });
  if (error) throw error;
  if (amount == null) return null;
  const { data: p } = await db.from("payments").select("gst, labs(name, email)").eq("order_id", order)
    .single<{ gst: number; labs: { name: string; email: string } }>();
  await notify(`Funds added: ${p?.labs.name}`, [
    `${p?.labs.name} (${p?.labs.email}) added ${inr(amount)} online, plus ${inrExact(p?.gst ?? 0)} GST.`,
    `Razorpay order ${order}, payment ${payment}.`,
  ]);
  return Number(amount);
}
