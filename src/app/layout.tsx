import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PGx Engine", template: "%s | PGx Engine" },
  description: "Run pharmacogenomic reports from your LIMS samples, then review and sign them.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
