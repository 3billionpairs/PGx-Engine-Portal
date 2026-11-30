import Link from "next/link";
import { requestNewPassword } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { COMPANY } from "@/lib/company";
import { AuthShell } from "../shell";

export const metadata = { title: "Forgot password" };

export default function ForgotPassword() {
  return (
    <AuthShell
      title="Forgot your password?"
      lead="Enter your lab's email. We'll let the PGx Engine team know, and they'll contact you with a new default password."
      below={
        <p className="mt-5 text-center text-sm text-ink-2">
          <Link href="/login" className="font-semibold text-brand underline-offset-2 hover:underline">Back to sign in</Link>
        </p>
      }
    >
      <ActionForm action={requestNewPassword} submit="Ask for a new password" pending="Sending…" wide>
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        </div>
      </ActionForm>
      <p className="mt-4 text-sm text-ink-2">In a hurry? Call us at {COMPANY.phone}.</p>
    </AuthShell>
  );
}
