"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { confirmPayment, startPayment, type Result } from "@/app/actions";
import { plural } from "@/lib/format";

type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type Razorpay = new (options: object) => { open(): void };

/** Razorpay's checkout script, loaded on first use. */
const loadCheckout = () =>
  new Promise<Razorpay>((ok, fail) => {
    const w = window as unknown as { Razorpay?: Razorpay };
    if (w.Razorpay) return ok(w.Razorpay);
    const s = Object.assign(document.createElement("script"), { src: "https://checkout.razorpay.com/v1/checkout.js" });
    s.onload = () => ok(w.Razorpay!);
    s.onerror = () => { s.remove(); fail(); };
    document.body.append(s);
  });

/**
 * Settings' Buy credits: a number of credits, then Razorpay's checkout for their price plus GST.
 * No rupee amount reaches this page; only Razorpay's own window shows what's paid.
 */
export function AddFunds() {
  const router = useRouter();
  const [amount, setAmount] = useState("10");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<Result>({});
  const n = Number(amount);
  const ok = Number.isInteger(n) && n >= 1 && n <= 10_000;

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setState({});
    const [{ checkout, error }, Razorpay] = await Promise.all([startPayment(n), loadCheckout().catch(() => null)]);
    if (!checkout || !Razorpay) {
      setBusy(false);
      return setState({ error: error ?? "The payment window didn't load. Check your internet connection and try again." });
    }
    new Razorpay({
      key: checkout.key,
      order_id: checkout.order,
      amount: checkout.paise,
      currency: "INR",
      name: "PGx Engine",
      description: remark.trim() || undefined, // the lab's own remark, shown in UPI apps and statements
      prefill: { email: checkout.email, contact: checkout.phone ?? undefined },
      theme: { color: "#1A5AA6" },
      handler: async (r: RazorpayResult) => {
        // If this fails, Razorpay's webhook still credits the payment.
        setState(await confirmPayment(r).catch(() => ({ notice: "Payment received. Your credits update within a few minutes." })));
        setBusy(false);
        router.refresh();
      },
      modal: { ondismiss: () => setBusy(false) },
    }).open();
  }

  return (
    <form onSubmit={pay} className="w-full max-w-64 space-y-2">
      <label htmlFor="amount" className="label">Buy credits</label>
      <div>
        <input
          id="amount" className="input tabular-nums" inputMode="numeric" autoComplete="off" required
          value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").replace(/^0+/, ""))}
        />
      </div>
      <label htmlFor="remark" className="label">Remark <span className="font-normal text-ink-3">(optional)</span></label>
      <input id="remark" className="input" maxLength={30} autoComplete="off" placeholder="e.g. PO 1234" value={remark} onChange={(e) => setRemark(e.target.value)} />
      <p className="text-[13px] text-ink-2">1 credit runs 1 report. The total, with GST, is shown in the payment window.</p>
      <button className="btn btn-primary w-full" disabled={!ok || busy}>
        <Plus className="size-4" aria-hidden /> {busy ? "Waiting for payment…" : ok ? `Buy ${plural(n, "credit")}` : "Buy credits"}
      </button>
      {state.error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state.notice && <p role="status" className="rounded-md bg-ok-soft px-3 py-2 text-sm text-ok">{state.notice}</p>}
    </form>
  );
}
