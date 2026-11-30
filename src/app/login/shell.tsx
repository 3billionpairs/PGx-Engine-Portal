import Link from "next/link";
import { Logo } from "@/components/ui";
import { INFO_PAGES } from "@/lib/company";

/** The centred card shared by the sign-in, forgot-password and password pages. */
export function AuthShell({ title, lead, below, children }: { title: string; lead: string; below?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-desk px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Logo className="size-9" />
          <span className="text-2xl font-bold tracking-[-0.01em] text-brand">PGx Engine</span>
        </div>
        <div className="panel p-7 shadow-[0_1px_3px_rgba(20,34,42,.08),0_10px_30px_rgba(20,34,42,.08)]">
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="mt-1 mb-6 text-sm text-ink-2">{lead}</p>
          {children}
        </div>
        {below}
        <nav aria-label="About and policies" className="mt-10 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[13px] text-ink-3">
          {INFO_PAGES.map((p) => (
            <Link key={p.href} href={p.href} className="underline-offset-2 hover:text-brand hover:underline">{p.label}</Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
