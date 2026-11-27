import { Star, Trash2 } from "lucide-react";
import { deleteSignature, makeDefaultSignature } from "@/app/actions";
import { SignatureForm } from "@/components/signature-form";
import { Body, PageHeader } from "@/components/ui";
import { getLab, type Signature } from "@/lib/db";

export const metadata = { title: "Signatures" };

const LINES = [
  { role: "approved", title: "Reviewed and approved by", hint: "Required on every signed report. Usually the lab director or consultant." },
  { role: "analysed", title: "Analysed by", hint: "Optional. The scientist who analysed the sample." },
] as const;

export default async function Signatures() {
  const { db } = await getLab();
  const { data: sigs } = await db.from("signatures").select("*").order("created_at").returns<Signature[]>();

  return (
    <>
      <PageHeader
        title="Signatures"
        lead="Save each signatory once. The default for each line is pre-selected when you sign."
      />
      <Body className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-8">
          {LINES.map(({ role, title, hint }) => {
            const mine = (sigs ?? []).filter((s) => s.role === role);
            return (
              <section key={role} aria-labelledby={`h-${role}`}>
                <h2 id={`h-${role}`} className="text-base font-semibold">{title}</h2>
                <p className="mb-3 text-sm text-ink-2">{hint}</p>
                {mine.length ? (
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {mine.map((s) => (
                      <li key={s.id} className={`panel overflow-hidden ${s.is_default ? "border-brand" : ""}`}>
                        <div className="grid h-28 place-items-center border-b border-rule-2 bg-white px-6">
                          <img src={s.image} alt={`Signature of ${s.name}`} className="max-h-20 max-w-full object-contain" />
                        </div>
                        <div className="flex items-center gap-3 p-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">{s.name}</p>
                            <p className="text-sm text-ink-2">{s.designation || "No designation"}</p>
                          </div>
                          {s.is_default ? (
                            <span className="pill bg-brand-soft text-brand"><Star className="size-3 fill-current" aria-hidden /> Default</span>
                          ) : (
                            <form action={makeDefaultSignature.bind(null, s.id)}>
                              <button className="btn btn-sm">Make default</button>
                            </form>
                          )}
                          <form action={deleteSignature.bind(null, s.id)}>
                            <button className="btn btn-sm btn-quiet text-ink-2 hover:text-bad" aria-label={`Delete ${s.name}'s signature`} title="Delete">
                              <Trash2 className="size-4" aria-hidden />
                            </button>
                          </form>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded border border-dashed border-rule px-4 py-6 text-center text-ink-2">
                    No signature saved for this line yet. Add one with the form.
                  </p>
                )}
              </section>
            );
          })}
          <p className="text-[13px] text-ink-3">
            Reports already signed keep the signature they were signed with, even if you delete it here.
          </p>
        </div>

        <section className="panel p-5 lg:sticky lg:top-6" aria-labelledby="add-h">
          <h2 id="add-h" className="mb-3 text-base font-semibold">Add a signature</h2>
          <SignatureForm />
        </section>
      </Body>
    </>
  );
}
