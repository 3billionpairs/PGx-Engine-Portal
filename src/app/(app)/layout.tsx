import { Nav } from "@/components/nav";
import { getLab } from "@/lib/db";
import { LOW_BALANCE } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { lab, user } = await getLab();
  return (
    <>
      <Nav labName={lab.name} email={user.email} lowBalance={lab.balance < LOW_BALANCE} />
      <main className="min-w-0 md:pl-56">{children}</main>
    </>
  );
}
