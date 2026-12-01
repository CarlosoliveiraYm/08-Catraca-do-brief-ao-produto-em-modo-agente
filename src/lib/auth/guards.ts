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
