"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Home, Layers, PenLine, Plus, Settings, TriangleAlert } from "lucide-react";
import { Logo } from "./ui";

const LINKS = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/batches", label: "Batches", icon: Layers },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/signatures", label: "Signatures", icon: PenLine },
];

export function Nav({ labName, email, lowBalance }: { labName: string; email: string; lowBalance: boolean }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) && path !== "/batches/new");

  return (
    <aside className="z-10 border-b border-rule bg-side md:fixed md:inset-y-0 md:flex md:w-56 md:flex-col md:border-r md:border-b-0">
      <div className="flex items-center gap-2.5 px-5 pt-4 md:pt-5 md:pb-4">
        <Logo className="size-6" />
        <span className="text-base font-semibold text-brand">PGx Engine</span>
        <Link href="/settings" className="btn btn-quiet btn-sm ml-auto md:hidden" aria-label="Settings"><Settings className="size-4" aria-hidden /></Link>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-col md:py-0" aria-label="Main">
        <Link href="/batches/new" className="btn btn-primary md:mx-2 md:mb-3" aria-current={path === "/batches/new" ? "page" : undefined}>
          <Plus className="size-4" aria-hidden /> New batch
        </Link>
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href) ? "page" : undefined}
            className="flex h-8 shrink-0 items-center gap-2.5 rounded px-3 text-ink-2 hover:bg-wash hover:text-ink aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand"
          >
            <Icon className="size-4" aria-hidden /> {label}
          </Link>
        ))}
      </nav>

      <div className={`space-y-3 border-rule-2 p-3 md:mt-auto md:block md:border-t ${lowBalance ? "" : "hidden"}`}>
        {lowBalance && (
          <div role="status" className="rounded border border-warn/30 bg-warn-soft p-3 text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-warn"><TriangleAlert className="size-4" aria-hidden /> Credits are low</p>
            <p className="mt-0.5 text-ink-2">Buy credits so new batches aren&apos;t blocked.</p>
            <Link href="/settings#funds" className="btn btn-sm mt-2 w-full">Buy credits</Link>
          </div>
        )}
        <Link
          href="/settings"
          aria-current={path.startsWith("/settings") ? "page" : undefined}
          className="hidden items-center gap-2 rounded px-2 py-1.5 hover:bg-wash aria-[current=page]:bg-brand-soft md:flex"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm leading-snug font-semibold">{labName}</span>
            <span className="block truncate text-[13px] text-ink-3">{email}</span>
          </span>
          <Settings className="size-4 shrink-0 text-ink-2" aria-label="Settings" />
        </Link>
      </div>
    </aside>
  );
}
