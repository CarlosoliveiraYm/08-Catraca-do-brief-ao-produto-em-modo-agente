// F4 — autenticação da API de parceiros por X-Api-Key (spec 2.2). Fail closed sem PARTNER_API_KEY.
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** true só se o cabeçalho X-Api-Key existir, não for vazio e for igual a PARTNER_API_KEY. */
export function isValidPartnerKey(provided: string | null | undefined, expected = process.env.PARTNER_API_KEY): boolean {
  if (!expected || !provided) return false;
  // Compara digests de tamanho fixo para não vazar o tamanho da chave pelo tempo.
  return timingSafeEqual(digest(provided), digest(expected));
}

export function checkPartnerKey(req: Request): boolean {
  return isValidPartnerKey(req.headers.get("x-api-key"));
}
