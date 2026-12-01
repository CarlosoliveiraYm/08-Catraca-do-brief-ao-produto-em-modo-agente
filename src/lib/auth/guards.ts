// Guards consumidos por F2–F7. Chame-os NO TOPO de cada página/handler (nunca só no layout).
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { accessDecision, loginUrl } from "./access";
import { findUserBySessionToken, SESSION_TTL_DAYS, type Role, type User } from "./service";

export const SESSION_COOKIE = "catraca_session";

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function getCurrentUser(): Promise<User | null> {
  return findUserBySessionToken(await getSessionToken());
}

async function requireRole(role: Role, nextPath: string): Promise<User> {
  const user = await getCurrentUser();
  const decision = accessDecision(user, role);
  if (decision === "login") redirect(loginUrl(nextPath));
  if (decision === "not_found") notFound();
  return user as User;
}

/** Visitante -> /login (307); participante -> 404; organizador -> User. (R13) */
export const requireOrganizer = (nextPath: string) => requireRole("organizer", nextPath);

/** Visitante -> /login (307); organizador -> 404; participante -> User. */
export const requireParticipant = (nextPath: string) => requireRole("participant", nextPath);

/** Resposta 303 (POST -> GET) para um caminho interno. */
export function seeOther(location: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: location } });
}

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

/** 404 sem nenhum dado (R13). */
export function notFoundResponse(): NextResponse {
  return new NextResponse("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

/**
 * Guard para route handlers da área de organizador (redirect()/notFound() são para páginas).
 * Visitante -> 303 /login; participante -> 404; organizador -> { user }.
 */
export async function authorizeOrganizerRequest(): Promise<{ user: User } | { response: NextResponse }> {
  const user = await getCurrentUser();
  const decision = accessDecision(user, "organizer");
  if (decision === "login") return { response: seeOther("/login") };
  if (decision === "not_found") return { response: notFoundResponse() };
  return { user: user as User };
}
