import { randomBytes } from "node:crypto";

const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

/** Gera um id com prefixo, ex.: newId("evt") -> "evt_k3j9x2m1qa" (10 caracteres base32 minúsculos). */
export function newId(prefix: "usr" | "evt" | "tkt", length = 10): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += BASE32[bytes[i] % 32];
  return `${prefix}_${out}`;
}
