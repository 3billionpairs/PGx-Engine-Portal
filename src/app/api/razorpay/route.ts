import { creditPayment, validSignature } from "@/lib/razorpay";

// Razorpay's webhook (Dashboard → Webhooks → this URL, event order.paid, with a secret that is also
// set as RAZORPAY_WEBHOOK_SECRET). It credits payments whose browser closed before the checkout
// callback ran. Anything but 2xx makes Razorpay retry.
export async function POST(req: Request) {
  const body = await req.text();
  if (!validSignature(body, req.headers.get("x-razorpay-signature") ?? "", process.env.RAZORPAY_WEBHOOK_SECRET ?? ""))
    return new Response("Bad signature", { status: 400 });
  const { event, payload } = JSON.parse(body);
  const payment = payload?.payment?.entity;
  if ((event === "order.paid" || event === "payment.captured") && payment?.order_id)
    await creditPayment(payment.order_id, payment.id);
  return new Response("OK");
}
