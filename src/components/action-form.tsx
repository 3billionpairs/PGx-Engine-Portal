"use client";

import { useActionState } from "react";
import type { Result } from "@/app/actions";

/** A form posting to a server action, showing the error or notice it returns. */
export function ActionForm({
  action, submit, pending: busy = "Saving…", className = "space-y-4", wide, children,
}: {
  action: (prev: Result, form: FormData) => Promise<Result>;
  submit: string;
  pending?: string;
  className?: string;
  wide?: boolean; // full-width button, as on the sign-in card
  children: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className={className}>
      {children}
      {state.error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state.notice && <p role="status" className="rounded-md bg-ok-soft px-3 py-2 text-sm text-ok">{state.notice}</p>}
      <button className={`btn btn-primary ${wide ? "h-11 w-full text-[15px]" : ""}`} disabled={pending}>
        {pending ? busy : submit}
      </button>
    </form>
  );
}
