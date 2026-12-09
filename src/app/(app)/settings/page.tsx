import Link from "next/link";
import { BookOpen, Building2, History, KeyRound, LogOut, Plus, TriangleAlert, Wallet } from "lucide-react";
import { signOut } from "@/app/actions";
import { Body, NoWrap, PageHeader } from "@/components/ui";
import { AddFunds } from "@/components/add-funds";
import { INFO_PAGES } from "@/lib/company";
import { getLab } from "@/lib/db";
import { fmtDateTime, inr, LOW_BALANCE, plural } from "@/lib/format";
import { razorpayKey } from "@/lib/razorpay";

export const metadata = { title: "Settings" };

type Txn = { id: number; amount: number; kind: string; note: string; created_at: string; batch_id: string | null; batches: { code: string } | null };
// Charges and refunds describe themselves ("3 reports at ₹1,500", "Refund for failed sample …").
const KIND: Record<string, string> = { topup: "Funds added", adjustment: "Adjustment" };
const RECENT = 10;

// The one page that talks about money: balance, the agreed price, and every movement.
export default async function Settings({ searchParams }: PageProps<"/settings">) {
  const { db, lab, user } = await getLab();
  const all = (await searchParams).all === "1";
  // ponytail: "Show all" caps at 200 entries; add paging when a lab needs older history.
  const { data: txns, count } = await db
    .from("wallet_txns")
    .select("id, amount, kind, note, created_at, batch_id, batches(code)", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(all ? 200 : RECENT)
    .returns<Txn[]>();
  const total = count ?? 0;

  return (
    <>
      <PageHeader title="Settings" lead="Your lab's account, balance and payments." />
      <Body className="max-w-6xl">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-6">
            <section id="funds" className="panel scroll-mt-6 overflow-hidden" aria-labelledby="funds-h">
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 p-6">
                <div>
                  <h2 id="funds-h" className="flex items-center gap-2 text-sm font-semibold text-ink-2">
                    <Wallet className="size-4" aria-hidden /> Balance
                  </h2>
                  <p className="mt-1.5 text-[34px] leading-none font-semibold tracking-[-0.01em] tabular-nums">{inr(lab.balance)}</p>
                  <p className="mt-2 text-ink-2">
                    Enough for {plural(Math.floor(lab.balance / lab.price_per_report), "report")} at {inr(lab.price_per_report)} each
                  </p>
                </div>
                {razorpayKey ? <AddFunds price={lab.price_per_report} /> : (
                  <div className="sm:text-right">
                    <button className="btn btn-primary" disabled><Plus className="size-4" aria-hidden /> Add funds</button>
                    <p className="mt-2 max-w-60 text-[13px] text-ink-2">
                      Online payment is being set up. To add funds now, <Link href="/contact" className="link">contact us</Link>.
                    </p>
                  </div>
                )}
              </div>
              {lab.balance < LOW_BALANCE && (
                <p role="status" className="flex items-center gap-2 border-t border-rule-2 bg-warn-soft px-6 py-2.5 text-sm font-semibold text-warn">
                  <TriangleAlert className="size-4 shrink-0" aria-hidden /> Your balance is running low. Add funds before your next batch.
                </p>
              )}
              <p className="border-t border-rule-2 bg-wash px-6 py-3 text-[13px] text-ink-2">
                The price per report is set in your agreement with PGx Engine and excludes GST, which is added when you add funds.
                Reports are charged when a batch is submitted, and refunded if they fail on our side. <Link href="/refunds" className="link">Refund policy</Link>
              </p>
            </section>

            <section className="panel overflow-hidden" aria-labelledby="txn-h">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3.5">
                <h2 id="txn-h" className="flex items-center gap-2 text-sm font-semibold text-ink-2"><History className="size-4" aria-hidden /> Transactions</h2>
                {total > RECENT && (
                  <Link href={all ? "/settings" : "/settings?all=1"} className="link text-sm" scroll={false}>
                    {all ? `Show the latest ${RECENT}` : `Show all ${total}`}
                  </Link>
                )}
              </div>
              {txns?.length ? (
                <div className="overflow-x-auto border-t border-rule">
                  <table className="tbl min-w-[520px]">
                    <thead>
                      <tr><th className="pl-5">Date</th><th>Details</th><th className="pr-5 text-right">Amount</th></tr>
                    </thead>
                    <tbody>
                      {txns.map((t) => (
                        <tr key={t.id}>
                          <td className="pl-5 whitespace-nowrap text-ink-2">{fmtDateTime(t.created_at)}</td>
                          <td>
                            {KIND[t.kind] ? `${KIND[t.kind]}: ${t.note}` : t.note}
                            {t.batches && <> in <Link href={`/batches/${t.batch_id}`} className="link"><NoWrap>{t.batches.code}</NoWrap></Link></>}
                          </td>
                          <td className={`pr-5 text-right font-semibold whitespace-nowrap tabular-nums ${t.amount > 0 ? "text-ok" : ""}`}>
                            {t.amount > 0 ? "+" : "−"}{inr(Math.abs(t.amount))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="border-t border-rule-2 px-5 py-8 text-center text-ink-2">No transactions yet. They appear here when funds are added or a batch is submitted.</p>
              )}
            </section>
          </div>

          <aside className="space-y-6">
            <section className="panel p-5" aria-labelledby="acct-h">
              <h2 id="acct-h" className="flex items-center gap-2 text-sm font-semibold text-ink-2"><Building2 className="size-4" aria-hidden /> Account</h2>
              <p className="mt-2 font-semibold">{lab.name}</p>
              <p className="text-sm break-all text-ink-2">{user.email}</p>
              {!lab.is_demo && (
                <Link href="/password" className="btn mt-4 w-full"><KeyRound className="size-4" aria-hidden /> Change password</Link>
              )}
              <form action={signOut} className={lab.is_demo ? "mt-4" : "mt-2"}>
                <button className="btn w-full"><LogOut className="size-4" aria-hidden /> Sign out</button>
              </form>
            </section>

            <nav className="panel p-5" aria-labelledby="info-h">
              <h2 id="info-h" className="flex items-center gap-2 text-sm font-semibold text-ink-2"><BookOpen className="size-4" aria-hidden /> About and policies</h2>
              <ul className="-mx-2 mt-2">
                {INFO_PAGES.map(({ href, label, icon: Icon }) => (
                  <li key={href}>
                    <Link href={href} className="flex items-center gap-2.5 rounded px-2 py-1.5 text-sm text-ink hover:bg-wash hover:text-brand">
                      <Icon className="size-4 shrink-0 text-ink-3" aria-hidden /> {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        </div>
      </Body>
    </>
  );
}
