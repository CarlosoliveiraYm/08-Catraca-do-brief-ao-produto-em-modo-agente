// Decisões puras de acesso e redirecionamento (testáveis sem o Next).
import type { Role, User } from "./service";

export type AccessDecision = "ok" | "login" | "not_found";

/** Visitante -> login; papel errado -> 404 (não revela nada); papel certo -> ok. (R13, AC-F1-07) */
export function accessDecision(user: Pick<User, "role"> | null, required: Role): AccessDecision {
  if (!user) return "login";
  return user.role === required ? "ok" : "not_found";
}

/** Aceita só caminhos internos ("/x"), recusando "//host" e "/\\host" (open redirect). */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/")) return null;
  if (next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

export function homeFor(role: Role): string {
  return role === "organizer" ? "/organizer/events" : "/";
}

export function loginUrl(nextPath: string): string {
  return `/login?next=${encodeURIComponent(nextPath)}`;
}

/** Destino do login inválido (C-07): só o código de erro e, se houver, o `next` seguro. */
export function loginFailureUrl(next: string | null): string {
  const qs = new URLSearchParams({ error: "invalid_credentials" });
  if (next) qs.set("next", next);
  return `/login?${qs.toString()}`;
}
