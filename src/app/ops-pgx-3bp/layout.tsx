import Link from "next/link";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/ui";
import { ADMIN, isAdmin } from "@/lib/admin";
import { signOutAdmin } from "./actions";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await isAdmin();
  return (
    <div className="min-h-screen bg-desk">
      <header className="border-b border-rule bg-paper">
        <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-5 py-3 md:px-8">
          <Logo className="size-7" />
          <Link href={ADMIN} className="text-lg font-bold text-brand">PGx Engine admin</Link>
          {admin && (
            <form action={signOutAdmin} className="ml-auto">
              <button className="btn btn-sm"><LogOut className="size-3.5" aria-hidden /> Sign out</button>
            </form>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 md:px-8">{children}</main>
    </div>
  );
}
