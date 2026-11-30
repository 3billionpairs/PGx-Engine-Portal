import Link from "next/link";
import { redirect } from "next/navigation";
import { setPassword, signOut } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { userDb } from "@/lib/db";
import { AuthShell } from "../login/shell";

export const metadata = { title: "Your password" };

// First sign-in (or after the admin issued a new default password): the lab must choose its own
// password before anything else. From Settings, it's an ordinary password change.
export default async function PasswordPage() {
  const db = await userDb();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: lab } = await db.from("labs").select("must_set_password, is_demo").single();
  if (!lab) redirect("/login?error=no-lab");
  const first = lab.must_set_password;

  return (
    <AuthShell
      title={first ? "Create your password" : "Change your password"}
      lead={
        first
          ? "You signed in with a default password from PGx Engine. Choose your own to continue. The default password then stops working."
          : `Choose a new password for ${user.email}.`
      }
      below={
        <div className="mt-5 text-center text-sm">
          {first ? (
            <form action={signOut}><button className="font-semibold text-brand underline-offset-2 hover:underline">Sign out</button></form>
          ) : (
            <Link href="/settings" className="font-semibold text-brand underline-offset-2 hover:underline">Back to Settings</Link>
          )}
        </div>
      }
    >
      {lab.is_demo ? (
        <p className="text-sm">The test account&apos;s password can&apos;t be changed, so everyone reviewing the portal can sign in.</p>
      ) : (
        <ActionForm action={setPassword} submit={first ? "Save and continue" : "Change password"} wide>
          <div>
            <label className="label" htmlFor="password">New password</label>
            <input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" />
            <p className="mt-1 text-[13px] text-ink-3">At least 10 characters.</p>
          </div>
          <div>
            <label className="label" htmlFor="confirm">Confirm new password</label>
            <input id="confirm" name="confirm" type="password" required autoComplete="new-password" className="input" />
          </div>
        </ActionForm>
      )}
    </AuthShell>
  );
}
