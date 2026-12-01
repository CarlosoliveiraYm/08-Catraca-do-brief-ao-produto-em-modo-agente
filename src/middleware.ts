import { NextResponse, type NextRequest } from "next/server";
import { canonicalManageQuery, isManagePath } from "@/lib/http/manage-query";

// Página de gestão: URL com parâmetros desconhecidos ou valores fora da lista é redirecionada para a
// versão canônica, para que nenhum texto livre da URL chegue ao HTML (AC-F5-08).
export function middleware(req: NextRequest) {
  if (req.method !== "GET" || !isManagePath(req.nextUrl.pathname)) return NextResponse.next();
  const clean = canonicalManageQuery(req.nextUrl.searchParams);
  if (!clean) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.search = clean.toString();
  return NextResponse.redirect(url, 307);
}

export const config = { matcher: "/organizer/events/:id" };
