import Link from "next/link";
import { DatabaseZap, Upload } from "lucide-react";
import { fetchFromLims } from "@/app/actions";
import { LimsPicker } from "@/components/lims-picker";
import { Body, PageHeader } from "@/components/ui";
import { UploadForm } from "@/components/upload-form";
import { getLab } from "@/lib/db";
import { creditsOf } from "@/lib/format";
import { DRUGS } from "@/lib/lims";

export const metadata = { title: "New batch" };

const LEAD = {
  choose: "Choose where this batch's samples come from. Each sample becomes a report.",
  lims: "Select the samples to run. Each one becomes a report.",
  upload: "Add gVCF files and choose each sample's genome build and drugs. Each file becomes a report.",
};

export default async function NewBatch({ searchParams }: PageProps<"/batches/new">) {
  const { lab } = await getLab();
  const { from } = await searchParams;
  const step = from === "lims" || from === "upload" ? from : "choose";
  // Only credits (how many reports the balance covers) reach the browser, never prices.
  const canAfford = creditsOf(lab.balance, lab.price_per_report);

  return (
    <>
      <PageHeader
        title="New batch"
        lead={LEAD[step]}
        back={step === "choose" ? { href: "/batches", label: "Batches" } : { href: "/batches/new", label: "New batch" }}
      />
      <Body>
        {step === "lims" && <LimsPicker initial={await fetchFromLims()} canAfford={canAfford} />}
        {step === "upload" && <UploadForm drugs={DRUGS} canAfford={canAfford} />}
        {step === "choose" && (
          <div className="grid max-w-4xl gap-4 sm:grid-cols-2">
            <Choice
              href="/batches/new?from=lims"
              icon={<DatabaseZap className="size-5" aria-hidden />}
              title="Fetch from LIMS"
              action="Fetch from LIMS"
              primary
            >
              Pick samples waiting in your lab&apos;s LIMS. Their patient details and requested drugs come with them.
            </Choice>
            <Choice
              href="/batches/new?from=upload"
              icon={<Upload className="size-5" aria-hidden />}
              title="Upload gVCF files"
              action="Upload files"
            >
              Choose gVCF files from your computer. Set each sample&apos;s genome build and drugs now, and its patient
              details before signing.
            </Choice>
          </div>
        )}
      </Body>
    </>
  );
}

function Choice({ href, icon, title, action, primary, children }: { href: string; icon: React.ReactNode; title: string; action: string; primary?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className="panel group flex flex-col p-6 transition-colors hover:border-brand focus-visible:border-brand">
      <span className="grid size-11 place-items-center rounded bg-brand-soft text-brand">{icon}</span>
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-1 flex-1 text-ink-2">{children}</p>
      <span className={`btn mt-5 self-start ${primary ? "btn-primary" : ""}`}>{action}</span>
    </Link>
  );
}
