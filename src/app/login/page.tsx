import Link from "next/link";
import { signIn } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { AuthShell } from "./shell";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;

  return (
    <AuthShell title="Sign in to your lab" lead="Run pharmacogenomic reports from your LIMS samples, then review and sign them.">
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
