import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Catraca",
  description: "Ingressos para eventos pequenos",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 960, margin: "0 auto", padding: 16 }}>
        <header>
          <Link href="/">
            <strong>Catraca</strong>
          </Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
