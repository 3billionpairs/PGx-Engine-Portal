import Link from "next/link";
import { BookOpen, Building2, Coins, History, KeyRound, LogOut, Plus, TriangleAlert } from "lucide-react";
import { signOut } from "@/app/actions";
import { Body, NoWrap, PageHeader } from "@/components/ui";
import { AddFunds } from "@/components/add-funds";
import { INFO_PAGES } from "@/lib/company";
import { getLab } from "@/lib/db";
import { creditsOf, fmtDateTime, LOW_CREDITS, plural } from "@/lib/format";
import { razorpayKey } from "@/lib/razorpay";

export const metadata = { title: "Settings" };

type Txn = { id: number; amount: number; kind: string; note: string; created_at: string; batch_id: string | null; batches: { code: string; price_per_report: number } | null };
// What each movement says. A charge's own note names the price ("3 reports at ₹1,500"), so it isn't shown.
const what = (t: Txn, credits: number) =>
  t.kind === "charge" ? `${plural(-credits, "report")} submitted`
  : t.kind === "topup" ? `Credits added: ${t.note}`
  : t.kind === "adjustment" ? `Adjustment: ${t.note}`
  : t.note; // refunds: "Refund for failed sample …"
const fmtCredits = (c: number) => (Number.isInteger(c) ? String(c) : c.toFixed(2));
const RECENT = 10;

// The lab's credits and every movement of them. Labs see credits only, never rupees or prices.
export default async function Settings({ searchParams }: PageProps<"/settings">) {
  const { db, lab, user } = await getLab();
  const all = (await searchParams).all === "1";
  // ponytail: "Show all" caps at 200 entries; add paging when a lab needs older history.
  const { data: txns, count } = await db
    .from("wallet_txns")
    .select("id, amount, kind, note, created_at, batch_id, batches(code, price_per_report)", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(all ? 200 : RECENT)
    .returns<Txn[]>();
  const total = count ?? 0;
  const credits = creditsOf(lab.balance, lab.price_per_report);

  return (
    <>
      <PageHeader title="Settings" lead="Your lab's account, credits and payments." />
      <Body className="max-w-6xl">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-6">
            <section id="funds" className="panel scroll-mt-6 overflow-hidden" aria-labelledby="funds-h">
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 p-6">
                <div>
                  <h2 id="funds-h" className="flex items-center gap-2 text-sm font-semibold text-ink-2">
                    <Coins className="size-4" aria-hidden /> Credits
                  </h2>
                  <p className="mt-1.5 text-[34px] leading-none font-semibold tracking-[-0.01em] tabular-nums">{credits}</p>
                  <p className="mt-2 text-ink-2">Enough for {plural(credits, "report")}</p>
                </div>
                {razorpayKey ? <AddFunds /> : (
                  <div className="sm:text-right">
                    <button className="btn btn-primary" disabled><Plus className="size-4" aria-hidden /> Buy credits</button>
                    <p className="mt-2 max-w-60 text-[13px] text-ink-2">
                      Online payment is being set up. To buy credits now, <Link href="/contact" className="link">contact us</Link>.
                    </p>
                  </div>
                )}
              </div>
              {credits < LOW_CREDITS && (
                <p role="status" className="flex items-center gap-2 border-t border-rule-2 bg-warn-soft px-6 py-2.5 text-sm font-semibold text-warn">
                  <TriangleAlert className="size-4 shrink-0" aria-hidden /> Your credits are running low. Buy more before your next batch.
                </p>
              )}
              <p className="border-t border-rule-2 bg-wash px-6 py-3 text-[13px] text-ink-2">
                Each report uses 1 credit when its batch is submitted. If a report fails on our side, its credit comes back. <Link href="/refunds" className="link">Refund policy</Link>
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
                      <tr><th className="pl-5">Date</th><th>Details</th><th className="pr-5 text-right">Credits</th></tr>
                    </thead>
                    <tbody>
                      {txns.map((t) => {
                        // Charges and refunds count at their batch's price; other movements at today's.
                        const c = t.amount / (t.batches?.price_per_report ?? lab.price_per_report);
                        return (
                          <tr key={t.id}>
                            <td className="pl-5 whitespace-nowrap text-ink-2">{fmtDateTime(t.created_at)}</td>
                            <td>
                              {what(t, c)}
                              {t.batches && <> in <Link href={`/batches/${t.batch_id}`} className="link"><NoWrap>{t.batches.code}</NoWrap></Link></>}
                            </td>
                            <td className={`pr-5 text-right font-semibold whitespace-nowrap tabular-nums ${c > 0 ? "text-ok" : ""}`}>
                              {c > 0 ? "+" : "−"}{fmtCredits(Math.abs(c))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="border-t border-rule-2 px-5 py-8 text-center text-ink-2">No transactions yet. They appear here when credits are bought or a batch is submitted.</p>
              )}
            </section>
          </div>

          <aside className="space-y-6">
            <section className="panel p-5" aria-labelledby="acct-h">
              <h2 id="acct-h" className="flex items-center gap-2 text-sm font-semibold text-ink-2"><Building2 className="size-4" aria-hidden /> Account</h2>
              <p className="mt-2 font-semibold">{lab.name}</p>
              <p className="text-sm break-all text-ink-2">{user.email}</p>
              <Link href="/password" className="btn mt-4 w-full"><KeyRound className="size-4" aria-hidden /> Change password</Link>
              <form action={signOut} className="mt-2">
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
