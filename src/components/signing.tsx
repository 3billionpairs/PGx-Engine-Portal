"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PenLine } from "lucide-react";
import { signReports } from "@/app/actions";
import type { Signature } from "@/lib/db";

type Pick = { analysed: string | null; approved: string | null };
const ROLES = [
  { role: "analysed", label: "Analysed by", optional: true },
  { role: "approved", label: "Reviewed and approved by", optional: false },
] as const;

const defaults = (sigs: Signature[]): Pick => {
  const of = (role: string) => (sigs.find((s) => s.role === role && s.is_default) ?? sigs.find((s) => s.role === role))?.id ?? null;
  return { analysed: of("analysed"), approved: of("approved") };
};

function SignaturePicker({ sigs, value, onChange, name }: { sigs: Signature[]; value: Pick; onChange: (p: Pick) => void; name: string }) {
  return (
    <div className="space-y-4">
      {ROLES.map(({ role, label, optional }) => {
        const mine = sigs.filter((s) => s.role === role);
        return (
          <fieldset key={role} className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">
              {label} {optional && <span className="font-normal text-ink-3">(optional)</span>}
            </legend>
            {!mine.length ? (
              <p className="rounded border border-dashed border-rule px-3 py-2.5 text-sm text-ink-2">
                No signature saved for this line. <Link href="/signatures" className="link font-semibold">Add one</Link>
              </p>
            ) : (
              <div className="space-y-1.5">
                {mine.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-3 rounded border border-rule bg-paper p-2 pr-3 hover:border-ink-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                    <input type="radio" name={`${name}-${role}`} className="sr-only" checked={value[role] === s.id} onChange={() => onChange({ ...value, [role]: s.id })} />
                    <span className="grid h-11 w-24 shrink-0 place-items-center rounded bg-white ring-1 ring-rule-2">
                      <img src={s.image} alt="" className="max-h-9 max-w-[88px] object-contain" />
                    </span>
                    <span className="min-w-0 text-sm leading-snug">
                      <span className="block truncate font-semibold">{s.name}</span>
                      <span className="block truncate text-ink-2">{s.designation}</span>
                    </span>
                  </label>
                ))}
                {optional && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm text-ink-2 has-[:checked]:font-semibold has-[:checked]:text-ink">
                    <input type="radio" name={`${name}-${role}`} className="accent-brand" checked={value[role] === null} onChange={() => onChange({ ...value, [role]: null })} />
                    Leave this line blank
                  </label>
                )}
              </div>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}

/** Sign one report from the review desk, then move to the next one waiting. */
export function SignPanel({ reportId, sigs, nextId }: { reportId: string; sigs: Signature[]; nextId: string | null }) {
  const [pick, setPick] = useState(() => defaults(sigs));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  const sign = (thenNext: boolean) =>
    start(async () => {
      setError("");
      const res = await signReports([reportId], pick.analysed, pick.approved);
      if (res.error) return setError(res.error);
      if (thenNext && nextId) router.push(`/reports/${nextId}`);
    });

  return (
    <div>
      <SignaturePicker sigs={sigs} value={pick} onChange={setPick} name="one" />
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-bad">{error}</p>}
      <div className="mt-4 flex flex-col gap-2">
        {nextId && (
          <button className="btn btn-primary h-9" disabled={pending || !pick.approved} onClick={() => sign(true)}>
            <PenLine className="size-4" aria-hidden /> {pending ? "Signing…" : "Sign and open next"}
          </button>
        )}
        <button className={`btn h-9 ${nextId ? "" : "btn-primary"}`} disabled={pending || !pick.approved} onClick={() => sign(false)}>
          {!nextId && <PenLine className="size-4" aria-hidden />} {pending && !nextId ? "Signing…" : "Sign report"}
        </button>
      </div>
    </div>
  );
}
