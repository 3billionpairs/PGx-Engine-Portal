import Link from "next/link";
import { AuthShell } from "./login/shell";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <AuthShell title="Page not found" lead="This page doesn’t exist, or it isn’t in your lab’s account. Check the link, or start again from the overview.">
      <Link href="/" className="btn btn-primary h-9 w-full">Go to the overview</Link>
    </AuthShell>
  );
}
