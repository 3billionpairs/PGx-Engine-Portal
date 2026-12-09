import Link from "next/link";
import { BellRing, KeyRound, TriangleAlert, UserPlus, Users } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { ADMIN, clientStatus, isAdmin } from "@/lib/admin";
import { adminDb } from "@/lib/db";
import { fmtDateTime, inr } from "@/lib/format";
import { addClient, dismissRequest, signInAdmin } from "./actions";

type Client = {
  id: string; name: string; email: string; balance: number; price_per_report: number; user_id: string | null;
  must_set_password: boolean; password_issued_at: string | null; password_help_at: string | null;
};
type Failed = { id: string; sample_id: string; failure_reason: string | null; updated_at: string; lab_id: string; labs: { name: string } };

export default async function AdminHome() {
  if (!(await isAdmin())) return <AdminLogin />;

  const db = adminDb();
  const [{ data: clients }, { data: failed }, { data: accounts }] = await Promise.all([
    db.from("labs").select("id, name, email, balance, price_per_report, user_id, must_set_password, password_issued_at, password_help_at").order("name").returns<Client[]>(),
    db.from("reports")
      .select("id, sample_id, failure_reason, updated_at, lab_id, labs(name)")
      .eq("status", "failed")
      .gte("updated_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
      .order("updated_at", { ascending: false })
      .limit(50)
      .returns<Failed[]>(),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const lastSignIn = new Map(accounts.users.map((u) => [u.id, u.last_sign_in_at ?? null]));
  const asked = (clients ?? []).filter((c) => c.password_help_at);

  return (
    <div className="space-y-8">
      <section aria-labelledby="alerts-h">
        <h1 id="alerts-h" className="flex items-center gap-2 text-xl font-bold"><BellRing className="size-5 text-brand" aria-hidden /> Needs attention</h1>
        {asked.length || failed?.length ? (
          <ul className="panel mt-3 divide-y divide-rule-2">
            {asked.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <KeyRound className="size-4 shrink-0 text-warn" aria-hidden />
                <p className="min-w-0 flex-1">
                  <Link href={`${ADMIN}/clients/${c.id}`} className="link font-semibold">{c.name}</Link> asked for a new password
                  <span className="block text-sm text-ink-2">{c.email} · {fmtDateTime(c.password_help_at!)}</span>
                </p>
                <Link href={`${ADMIN}/clients/${c.id}#password`} className="btn btn-sm btn-primary">Issue a password</Link>
                <form action={dismissRequest.bind(null, c.id)}><button className="btn btn-sm">Dismiss</button></form>
              </li>
            ))}
            {failed?.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <TriangleAlert className="size-4 shrink-0 text-bad" aria-hidden />
                <p className="min-w-0 flex-1">
                  <Link href={`${ADMIN}/clients/${r.lab_id}`} className="link font-semibold">{r.labs.name}</Link>: sample{" "}
                  <span className="font-semibold">{r.sample_id}</span> failed after 3 runs and was refunded
                  <span className="block text-sm text-ink-2">{fmtDateTime(r.updated_at)}{r.failure_reason && ` · ${r.failure_reason}`}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel mt-3 px-5 py-6 text-center text-ink-2">Nothing needs attention. Password requests and failed samples (last 30 days) appear here.</p>
        )}
      </section>

      <section aria-labelledby="clients-h">
        <h2 id="clients-h" className="flex items-center gap-2 text-lg font-bold"><Users className="size-5 text-brand" aria-hidden /> Clients</h2>
        <div className="panel mt-3 overflow-x-auto">
          {clients?.length ? (
            <table className="tbl min-w-[760px]">
              <thead>
                <tr><th className="pl-5">Lab</th><th>Status</th><th className="text-right">Balance</th><th className="text-right">Price</th><th className="pr-5">Last sign-in</th></tr>
              </thead>
              <tbody>
                {clients.map((c) => {
                  const last = c.user_id ? lastSignIn.get(c.user_id) : null;
                  return (
                    <tr key={c.id}>
                      <td className="pl-5">
                        <Link href={`${ADMIN}/clients/${c.id}`} className="link font-semibold">{c.name}</Link>
                        <span className="block text-sm break-all text-ink-2">{c.email}</span>
                      </td>
                      <td>{clientStatus(c, last)}</td>
                      <td className="text-right tabular-nums">{inr(c.balance)}</td>
                      <td className="text-right tabular-nums">{inr(c.price_per_report)}</td>
                      <td className="pr-5 whitespace-nowrap text-ink-2">{last ? fmtDateTime(last) : "Never"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-6 text-center text-ink-2">No clients yet. Add the first one below.</p>
          )}
        </div>
      </section>

      <section aria-labelledby="new-h" className="panel max-w-2xl p-6">
        <h2 id="new-h" className="flex items-center gap-2 text-lg font-bold"><UserPlus className="size-5 text-brand" aria-hidden /> New client</h2>
        <p className="mt-1 mb-5 text-sm text-ink-2">
          The lab signs in with this email and the default password, then chooses its own password.
        </p>
        <ActionForm action={addClient} submit="Add client" pending="Adding…">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="name">Lab name</label>
              <input id="name" name="name" required className="input" />
            </div>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" required className="input" />
            </div>
            <div>
              <label className="label" htmlFor="phone">Billing phone</label>
              <input id="phone" name="phone" type="tel" required placeholder="10-digit mobile" className="input" />
            </div>
            <p className="-mt-2 text-[13px] text-ink-3 sm:col-span-2">Both are filled in for the lab when it pays online.</p>
            <div>
              <label className="label" htmlFor="price">Price per report (₹)</label>
              <input id="price" name="price" inputMode="decimal" required defaultValue="1500" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="balance">Opening balance (₹)</label>
              <input id="balance" name="balance" inputMode="decimal" defaultValue="0" className="input" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="password">Default password</label>
              <input id="password" name="password" minLength={8} placeholder="Leave empty to make one up" autoComplete="off" className="input font-mono" />
              <p className="mt-1 text-[13px] text-ink-3">It works for 7 days, or until the lab chooses its own.</p>
            </div>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}

function AdminLogin() {
  return (
    <div className="panel mx-auto mt-10 max-w-sm p-7">
      <h1 className="text-xl font-bold">Admin sign-in</h1>
      <p className="mt-1 mb-6 text-sm text-ink-2">Enter the admin password.</p>
      <ActionForm action={signInAdmin} submit="Sign in" pending="Signing in…" wide>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
        </div>
      </ActionForm>
    </div>
  );
}
