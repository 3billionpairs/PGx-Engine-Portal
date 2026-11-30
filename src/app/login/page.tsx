import Link from "next/link";
import { signIn } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { adminDb } from "@/lib/db";
import { AuthShell } from "./shell";

export const metadata = { title: "Sign in" };

// ponytail: the shared test account, for Razorpay's review of the site. When payments are live,
// delete this notice, DEMO_PASSWORD and the test lab (labs.is_demo).
const DEMO_PASSWORD = "test-pgx";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const { data: demo } = await adminDb().from("labs").select("email").eq("is_demo", true).limit(1).maybeSingle();

  return (
    <AuthShell title="Sign in to your lab" lead="Run pharmacogenomic reports from your LIMS samples, then review and sign them.">
      {demo && (
        <div role="note" className="mb-5 rounded-md bg-warn-soft px-3.5 py-3 text-sm">
          <p className="font-semibold text-warn">This portal is in testing</p>
          <p className="mt-1">To look around, sign in with the test account:</p>
          <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3">
            <dt className="text-ink-2">Email</dt><dd className="font-semibold break-all">{demo.email}</dd>
            <dt className="text-ink-2">Password</dt><dd className="font-semibold">{DEMO_PASSWORD}</dd>
          </dl>
        </div>
      )}
      {error === "no-lab" && (
        <p role="alert" className="mb-4 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
          Your account isn&apos;t linked to a lab. Contact PGx Engine support.
        </p>
      )}
      <ActionForm action={signIn} submit="Sign in" pending="Signing in…" wide>
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        </div>
      </ActionForm>
      <p className="mt-4 text-center text-sm">
        <Link href="/login/forgot" className="link">Forgot password?</Link>
      </p>
    </AuthShell>
  );
}
