import { Nav } from "@/components/nav";
import { getLab } from "@/lib/db";
import { creditsOf, LOW_CREDITS } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { lab, user } = await getLab();
  return (
    <>
      <Nav labName={lab.name} email={user.email} lowBalance={creditsOf(lab.balance, lab.price_per_report) < LOW_CREDITS} />
      <main className="min-w-0 md:pl-56">{children}</main>
    </>
  );
}
