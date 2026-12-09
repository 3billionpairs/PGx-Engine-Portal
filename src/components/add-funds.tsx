"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { confirmPayment, startPayment, type Result } from "@/app/actions";
import { gstOn, inrExact, plural } from "@/lib/format";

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

/** Settings' Add funds: an amount, then Razorpay's checkout for it plus GST. */
export function AddFunds({ price }: { price: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(price * 10));
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<Result>({});
  const n = Number(amount);
  const ok = Number.isInteger(n) && n >= 1;
  const total = n + gstOn(n);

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
        setState(await confirmPayment(r).catch(() => ({ notice: "Payment received. Your balance updates within a few minutes." })));
        setBusy(false);
        router.refresh();
      },
      modal: { ondismiss: () => setBusy(false) },
    }).open();
  }

  return (
    <form onSubmit={pay} className="w-full max-w-64 space-y-2">
      <label htmlFor="amount" className="label">Add funds</label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-ink-2" aria-hidden>₹</span>
        <input
          id="amount" className="input pl-6 tabular-nums" inputMode="numeric" autoComplete="off" required
          value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").replace(/^0+/, ""))}
        />
      </div>
      <label htmlFor="remark" className="label">Remark <span className="font-normal text-ink-3">(optional)</span></label>
      <input id="remark" className="input" maxLength={30} autoComplete="off" placeholder="e.g. PO 1234" value={remark} onChange={(e) => setRemark(e.target.value)} />
      {ok && (
        <p className="text-[13px] text-ink-2">
          {n >= price && `Enough for ${plural(Math.floor(n / price), "report")}. `}Plus {inrExact(gstOn(n))} GST (18%) and the payment gateway&apos;s fee, shown at checkout.
        </p>
      )}
      <button className="btn btn-primary w-full" disabled={!ok || busy}>
        <Plus className="size-4" aria-hidden /> {busy ? "Waiting for payment…" : ok ? `Pay ${inrExact(total)}` : "Add funds"}
      </button>
      {state.error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state.notice && <p role="status" className="rounded-md bg-ok-soft px-3 py-2 text-sm text-ok">{state.notice}</p>}
    </form>
  );
}
