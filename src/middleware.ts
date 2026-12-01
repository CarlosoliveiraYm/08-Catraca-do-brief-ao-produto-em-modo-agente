import { NextResponse, type NextRequest } from "next/server";
import { canonicalManageQuery, isManagePath } from "@/lib/http/manage-query";

// Página de gestão (AC-F5-08): nenhum texto livre vindo da URL pode chegar ao HTML.
// - Só GET/HEAD renderizam a página (os formulários postam em /api/...); outros métodos -> 405.
// - URL com parâmetros desconhecidos ou valores fora da lista -> REWRITE para a versão canônica:
//   responde 200 no mesmo endereço, mas o servidor renderiza só a query limpa (nada da URL forjada
//   chega ao HTML, nem ao payload RSC).
export function middleware(req: NextRequest) {
  if (!isManagePath(req.nextUrl.pathname)) return NextResponse.next();
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new NextResponse("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const clean = canonicalManageQuery(req.nextUrl.searchParams);
  if (!clean) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.search = clean.toString();
  return NextResponse.rewrite(url);
}

export const config = { matcher: "/organizer/events/:id" };
