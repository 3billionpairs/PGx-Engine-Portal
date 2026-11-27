import Link from "next/link";
import { Logo } from "@/components/ui";
import { COMPANY } from "@/lib/company";
import { InfoNav } from "./nav";

// Public pages: anyone can read them without signing in.
export default function InfoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-rule-2 bg-side">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <Logo className="size-7" />
            <span className="text-lg font-bold text-brand">PGx Engine</span>
          </Link>
          <Link href="/" className="btn btn-sm ml-auto">Open the portal</Link>
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-8 sm:px-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
        <InfoNav />
        <main className="doc">{children}</main>
      </div>
      <footer className="border-t border-rule-2">
        <p className="mx-auto max-w-5xl px-4 py-5 text-sm text-ink-3 sm:px-6">
          © {new Date().getFullYear()} {COMPANY.name}. PGx Engine is a pharmacogenomic reporting service for clinical labs.
        </p>
      </footer>
    </div>
  );
}
