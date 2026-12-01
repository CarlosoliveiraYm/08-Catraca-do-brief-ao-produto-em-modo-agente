import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Catraca",
  description: "Ingressos para eventos pequenos",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 960, margin: "0 auto", padding: 16 }}>
        <header style={{ display: "flex", gap: 16, alignItems: "center", borderBottom: "1px solid #ddd", paddingBottom: 8 }}>
          <Link href="/">
            <strong>Catraca</strong>
          </Link>
          <nav style={{ display: "flex", gap: 12, alignItems: "center", marginLeft: "auto" }}>
            {!user && (
              <>
                <Link href="/login">Entrar</Link>
                <Link href="/signup">Criar conta</Link>
              </>
            )}
            {user && (
              <>
                <span>{user.name}</span>
                {user.role === "organizer" ? (
                  <Link href="/organizer/events">Meus eventos</Link>
                ) : (
                  <Link href="/me/tickets">Meus ingressos</Link>
                )}
                <form method="post" action="/api/auth/logout">
                  <button type="submit">Sair</button>
                </form>
              </>
            )}
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
