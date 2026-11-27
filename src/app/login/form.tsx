"use client";

import { useActionState } from "react";
import { signIn, signUp, type Result } from "@/app/actions";

export function AuthForm({ create }: { create: boolean }) {
  const [state, action, pending] = useActionState<Result, FormData>(create ? signUp : signIn, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required minLength={create ? 10 : undefined}
          autoComplete={create ? "new-password" : "current-password"} className="input" />
        {create && <p className="mt-1 text-[13px] text-ink-3">At least 10 characters.</p>}
      </div>
      {create && (
        <div>
          <label className="label" htmlFor="confirm">Confirm password</label>
          <input id="confirm" name="confirm" type="password" required autoComplete="new-password" className="input" />
        </div>
      )}
      {state.error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state.notice && <p role="status" className="rounded-md bg-ok-soft px-3 py-2 text-sm text-ok">{state.notice}</p>}
      <button className="btn btn-primary h-11 w-full text-[15px]" disabled={pending}>
        {pending ? (create ? "Creating account…" : "Signing in…") : create ? "Create account" : "Sign in"}
      </button>
    </form>
  );
}
