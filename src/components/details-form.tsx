"use client";

import { startTransition, useActionState } from "react";
import { saveDetails } from "@/app/actions";
import type { BasicInfo } from "@/lib/lims";

/** Patient, specimen and order details for an uploaded sample, typed in before signing. */
export function DetailsForm({ reportId, details }: { reportId: string; details: BasicInfo }) {
  const [state, action, pending] = useActionState(saveDetails.bind(null, reportId), null);
  const { patient: p, specimen: s, order: o } = details;
  return (
    // Submitted by hand rather than through the form's action, so React doesn't reset the fields
    // after saving and the "Details saved." message stays.
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-2 text-sm font-semibold text-ink-2">Patient</legend>
        <Field name="name" label="Name" value={p.name} autoComplete="off" required />
        <div className="grid grid-cols-2 gap-3">
          <Field name="age" label="Age (years)" value={p.age} inputMode="numeric" />
          <label className="block">
            <span className="label">Sex</span>
            <select name="sex" defaultValue={p.sex} className="input">
              <option value="">Choose…</option>
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
          </label>
        </div>
        <Field name="patientId" label="Patient ID" value={p.patientId} />
        <Field name="ancestry" label="Ancestry" value={p.ancestry} />
      </fieldset>

      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-2 text-sm font-semibold text-ink-2">Specimen</legend>
        <Field name="sampleId" label="Sample ID" value={s.sampleId} required maxLength={64} />
        <Field name="type" label="Specimen type" value={s.type} placeholder="e.g. Peripheral blood (EDTA)" />
        <div className="grid grid-cols-2 gap-3">
          <Field name="collectedDate" label="Collected" value={s.collectedDate} type="date" />
          <Field name="receivedDate" label="Received" value={s.receivedDate} type="date" />
        </div>
      </fieldset>

      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-2 text-sm font-semibold text-ink-2">Ordered by</legend>
        <Field name="clinician" label="Clinician" value={o.clinician} />
        <Field name="facility" label="Facility" value={o.facility} />
        <Field name="indication" label="Reason for testing" value={o.indication} />
      </fieldset>

      {state?.error && <p role="alert" className="rounded bg-bad-soft px-3 py-2 text-sm font-semibold text-bad">{state.error}</p>}
      {state?.notice && <p role="status" className="rounded bg-ok-soft px-3 py-2 text-sm font-semibold text-ok">{state.notice}</p>}
      <button className="btn btn-primary h-9 w-full" disabled={pending}>{pending ? "Saving…" : "Save details"}</button>
    </form>
  );
}

function Field({ name, label, value, ...rest }: { name: string; label: string; value: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input name={name} defaultValue={value} className="input" {...rest} />
    </label>
  );
}
