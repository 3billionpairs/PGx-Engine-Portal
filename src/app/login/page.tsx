import Link from "next/link";
import { Logo } from "@/components/ui";
import { INFO_PAGES } from "@/lib/company";
import { AuthForm } from "./form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { mode, error } = await searchParams;
  const create = mode === "create";

  return (
    <main className="grid min-h-screen place-items-center bg-desk px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Logo className="size-9" />
          <span className="text-2xl font-bold tracking-[-0.01em] text-brand">PGx Engine</span>
        </div>
        <div className="panel p-7 shadow-[0_1px_3px_rgba(20,34,42,.08),0_10px_30px_rgba(20,34,42,.08)]">
          <h1 className="text-xl font-bold">{create ? "Create your lab's account" : "Sign in to your lab"}</h1>
          <p className="mt-1 mb-6 text-sm text-ink-2">
            {create
              ? "Use the email your lab registered with PGx Engine, then choose a password."
              : "Run pharmacogenomic reports from your LIMS samples, then review and sign them."}
          </p>
          {error === "no-lab" && (
            <p role="alert" className="mb-4 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
              Your account isn&apos;t linked to a lab. Contact PGx Engine support.
            </p>
          )}
          {/* Keyed so switching sign-in ↔ create rebuilds the form with the right action. */}
          <AuthForm key={create ? "create" : "sign-in"} create={create} />
        </div>
        <p className="mt-5 text-center text-sm text-ink-2">
          {create ? (
            <>Already have an account? <Link href="/login" className="font-semibold text-brand underline-offset-2 hover:underline">Sign in</Link></>
          ) : (
            <>First time here? <Link href="/login?mode=create" className="font-semibold text-brand underline-offset-2 hover:underline">Create your account</Link></>
          )}
        </p>
        <nav aria-label="About and policies" className="mt-10 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[13px] text-ink-3">
          {INFO_PAGES.map((p) => (
            <Link key={p.href} href={p.href} className="underline-offset-2 hover:text-brand hover:underline">{p.label}</Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
