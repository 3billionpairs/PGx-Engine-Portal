"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { INFO_PAGES } from "@/lib/company";

export function InfoNav() {
  const here = usePathname();
  return (
    <nav aria-label="About and policies">
      <ul className="flex flex-wrap gap-1 md:flex-col">
        {INFO_PAGES.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={here === href ? "page" : undefined}
              className="flex items-center gap-2 rounded px-2.5 py-1.5 text-sm text-ink-2 hover:bg-side hover:text-ink aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand"
            >
              <Icon className="size-4 shrink-0" aria-hidden /> {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
