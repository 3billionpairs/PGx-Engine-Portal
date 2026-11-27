import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { BatchSummary } from "@/lib/db";
import { STATUS, type Shown } from "@/lib/format";

export function Logo({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="5" fill="#1A5AA6" />
      <path d="M11 6.5c0 7.5 10 11.5 10 19M21 6.5c0 7.5-10 11.5-10 19" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M12.6 10.5h6.8M12.6 21.5h6.8" stroke="#A9C8EE" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function PageHeader({
  title, lead, actions, back,
}: { title: React.ReactNode; lead?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 pt-6 pb-5 md:px-8 md:pt-8">
      <div className="min-w-0">
        {back && <Link href={back.href} className="mb-1 -ml-1 inline-flex items-center gap-0.5 text-sm text-ink-2 hover:text-brand"><ChevronLeft className="size-4" aria-hidden /> {back.label}</Link>}
        <h1 className="text-[22px] leading-tight font-semibold">{title}</h1>
        {lead && <p className="mt-1 max-w-[75ch] text-ink-2">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export const Body = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`px-5 pb-16 md:px-8 ${className}`}>{children}</div>
);

export function StatusPill({ status, label }: { status: Shown; label?: string }) {
  const s = STATUS[status];
  return (
    <span className={`pill ${s.cls}`}>
      <span className={`size-1.5 rounded-full ${s.dot} ${status === "processing" ? "motion-safe:animate-pulse" : ""}`} aria-hidden />
      {label ?? s.label}
    </span>
  );
}

/** Where a batch stands: anything still running wins, then whatever is waiting on the lab. */
export function batchStatus(b: BatchSummary): { status: Shown; label: string } {
  if (b.processing) return { status: "processing", label: `${b.processing} processing` };
  if (b.ready) return { status: "ready", label: `${b.ready} awaiting signature` };
  if (b.to_export) return { status: "ready", label: `${b.to_export} to export` };
  if (b.signed) return { status: "exported", label: "Complete" };
  return { status: "failed", label: "Failed" };
}

export function Empty({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded border border-dashed border-rule px-6 py-12 text-center">
      {icon && <div className="mb-2 text-ink-3">{icon}</div>}
      <p className="font-semibold">{title}</p>
      <div className="mt-1 text-ink-2">{children}</div>
    </div>
  );
}

export const NoWrap = ({ children }: { children: React.ReactNode }) => <span className="whitespace-nowrap">{children}</span>;
