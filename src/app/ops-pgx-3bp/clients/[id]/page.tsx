import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, History, KeyRound, Layers, Wallet } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { ADMIN, clientStatus, requireAdmin } from "@/lib/admin";
import { adminDb } from "@/lib/db";
import { creditsOf, fmtDateTime, inr, plural } from "@/lib/format";
import { addFunds, issuePassword, updateClient } from "../../actions";

type Batch = { id: string; code: string; created_at: string; created_by: string; total: number; processing: number; signed: number; failed: number };
type Txn = { id: number; amount: number; kind: string; note: string; created_at: string };

export default async function ClientPage({ params }: PageProps<"/ops-pgx-3bp/clients/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const db = adminDb();
  const { data: lab } = await db.from("labs").select("*").eq("id", id).maybeSingle();
  if (!lab) notFound();
  const [{ data: batches }, { data: txns }, account] = await Promise.all([
    db.from("batch_summary").select("id, code, created_at, created_by, total, processing, signed, failed").eq("lab_id", id)
      .order("created_at", { ascending: false }).limit(50).returns<Batch[]>(),
    db.from("wallet_txns").select("id, amount, kind, note, created_at").eq("lab_id", id)
      .order("created_at", { ascending: false }).limit(50).returns<Txn[]>(),
    lab.user_id ? db.auth.admin.getUserById(lab.user_id) : null,
  ]);
  const last = account?.data.user?.last_sign_in_at ?? null;

  return (
    <div className="space-y-6">
      <div>
        <Link href={ADMIN} className="link inline-flex items-center gap-1 text-sm"><ArrowLeft className="size-3.5" aria-hidden /> All clients</Link>
        <h1 className="mt-2 text-2xl font-bold">{lab.name}</h1>
        <p className="text-ink-2">
          <span className="break-all">{lab.email}</span>{lab.phone && ` · ${lab.phone}`} · {clientStatus(lab, last)} · Last sign-in: {last ? fmtDateTime(last) : "never"}
        </p>
      </div>

      {lab.password_help_at && (
        <p role="status" className="rounded-md bg-warn-soft px-4 py-3 font-semibold text-warn">
          Asked for a new password on {fmtDateTime(lab.password_help_at)}. Issue one below, then share it with the lab.
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section id="password" className="panel scroll-mt-6 p-6" aria-labelledby="pw-h">
          <h2 id="pw-h" className="flex items-center gap-2 font-bold"><KeyRound className="size-4 text-brand" aria-hidden /> Issue a new default password</h2>
          <p className="mt-1 mb-4 text-sm text-ink-2">
            Replaces the lab&apos;s password. At their next sign-in (within 7 days) they use this one, then choose their own.
          </p>
          <ActionForm action={issuePassword.bind(null, lab.id)} submit="Issue password" pending="Issuing…">
            <div>
              <label className="label" htmlFor="password">Default password</label>
              <input id="password" name="password" minLength={8} placeholder="Leave empty to make one up" autoComplete="off" className="input font-mono" />
            </div>
          </ActionForm>
        </section>

        <section className="panel p-6" aria-labelledby="funds-h">
          <h2 id="funds-h" className="flex items-center gap-2 font-bold"><Wallet className="size-4 text-brand" aria-hidden /> Balance: {inr(lab.balance)} <span className="font-normal text-ink-2">({plural(creditsOf(lab.balance, lab.price_per_report), "credit")})</span></h2>
          <p className="mt-1 mb-4 text-sm text-ink-2">Add funds the lab paid outside the portal. A negative amount is a correction.</p>
          <ActionForm action={addFunds.bind(null, lab.id)} submit="Add to balance">
            <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
              <div>
                <label className="label" htmlFor="amount">Amount (₹)</label>
                <input id="amount" name="amount" inputMode="decimal" required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="note">Note</label>
                <input id="note" name="note" placeholder="e.g. NEFT UTR 1234" className="input" />
              </div>
            </div>
          </ActionForm>
        </section>

        <section className="panel p-6" aria-labelledby="details-h">
          <h2 id="details-h" className="flex items-center gap-2 font-bold"><Building2 className="size-4 text-brand" aria-hidden /> Details</h2>
          <ActionForm action={updateClient.bind(null, lab.id)} submit="Save" className="mt-4 space-y-4">
            <div>
              <label className="label" htmlFor="name">Lab name</label>
              <input id="name" name="name" required defaultValue={lab.name} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="price">Price per report (₹)</label>
              <input id="price" name="price" inputMode="decimal" required defaultValue={String(lab.price_per_report)} className="input max-w-40" />
            </div>
            <div>
              <label className="label" htmlFor="phone">Billing phone</label>
              <input id="phone" name="phone" type="tel" defaultValue={lab.phone ?? ""} placeholder="10-digit mobile" className="input max-w-60" />
              <p className="mt-1 text-[13px] text-ink-3">Filled in for the lab, with its email, when it pays online.</p>
            </div>
          </ActionForm>
        </section>
      </div>

      <section className="panel overflow-hidden" aria-labelledby="batches-h">
        <h2 id="batches-h" className="flex items-center gap-2 px-5 py-3.5 font-bold"><Layers className="size-4 text-brand" aria-hidden /> Batches</h2>
        {batches?.length ? (
          <div className="overflow-x-auto border-t border-rule">
            <table className="tbl min-w-[640px]">
              <thead>
                <tr><th className="pl-5">Batch</th><th>Submitted</th><th>By</th><th className="text-right">Samples</th><th className="text-right">Signed</th><th className="pr-5 text-right">Failed</th></tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="pl-5 font-semibold">{b.code}{b.processing > 0 && <span className="ml-2 text-sm font-normal text-ink-2">{b.processing} running</span>}</td>
                    <td className="whitespace-nowrap text-ink-2">{fmtDateTime(b.created_at)}</td>
                    <td className="break-all text-ink-2">{b.created_by}</td>
                    <td className="text-right tabular-nums">{b.total}</td>
                    <td className="text-right tabular-nums">{b.signed}</td>
                    <td className={`pr-5 text-right tabular-nums ${b.failed ? "font-semibold text-bad" : ""}`}>{b.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="border-t border-rule-2 px-5 py-6 text-center text-ink-2">No batches yet.</p>
        )}
      </section>

      <section className="panel overflow-hidden" aria-labelledby="txn-h">
        <h2 id="txn-h" className="flex items-center gap-2 px-5 py-3.5 font-bold"><History className="size-4 text-brand" aria-hidden /> Transactions</h2>
        {txns?.length ? (
          <div className="overflow-x-auto border-t border-rule">
            <table className="tbl min-w-[520px]">
              <thead><tr><th className="pl-5">Date</th><th>Details</th><th className="pr-5 text-right">Amount</th></tr></thead>
              <tbody>
                {txns.map((t) => (
                  <tr key={t.id}>
                    <td className="pl-5 whitespace-nowrap text-ink-2">{fmtDateTime(t.created_at)}</td>
                    <td>{t.note}</td>
                    <td className={`pr-5 text-right font-semibold whitespace-nowrap tabular-nums ${t.amount > 0 ? "text-ok" : ""}`}>
                      {t.amount > 0 ? "+" : "−"}{inr(Math.abs(t.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="border-t border-rule-2 px-5 py-6 text-center text-ink-2">No transactions yet.</p>
        )}
      </section>
    </div>
  );
}
