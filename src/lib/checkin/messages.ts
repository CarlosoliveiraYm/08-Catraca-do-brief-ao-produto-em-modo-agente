// Mensagens do check-in exatamente como no brief (R10).
export type CheckinResult = "invalid" | "cancelled" | "not_confirmed" | "already_used" | "ok";

export const CHECKIN_MESSAGES: Record<CheckinResult, string> = {
  invalid: "Ingresso inválido para este evento",
  cancelled: "Evento cancelado",
  not_confirmed: "Ingresso não confirmado",
  already_used: "Ingresso já utilizado",
  ok: "Entrada liberada",
};

export function isCheckinResult(value: unknown): value is CheckinResult {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CHECKIN_MESSAGES, value);
}

/** Normalização do código digitado na porta: sem espaços nas pontas, em maiúsculas. */
export function normalizeCode(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toUpperCase() : "";
}
