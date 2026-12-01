// F4 — respostas da API de parceiros (spec 2.6): sempre JSON, sem cache, sem campos extras.
import { checkPartnerKey } from "./auth";

export type PartnerErrorCode =
  | "unauthorized"
  | "invalid_request"
  | "event_not_available"
  | "sold_out"
  | "ticket_not_found";

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export function partnerError(status: number, code: PartnerErrorCode): Response {
  return json(status, { error: code });
}

/** Primeiro passo de toda rota: 401 sem chave válida (mesmo para ids inexistentes). */
export function requirePartnerKey(req: Request): Response | null {
  return checkPartnerKey(req) ? null : partnerError(401, "unauthorized");
}
