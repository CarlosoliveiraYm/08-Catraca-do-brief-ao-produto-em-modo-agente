import { APP_OFFSET } from "@/lib/format";

/** Códigos de erro e mensagens de evento (spec F2, seção 2.4). */
export const EVENT_ERRORS = {
  invalid_name: "Informe o nome do evento",
  invalid_venue: "Informe o local do evento",
  invalid_starts_at: "Informe uma data e hora de início válidas",
  past_starts_at: "A data de início precisa estar no futuro",
  invalid_capacity: "A lotação precisa ser um número inteiro maior ou igual a 1",
  invalid_price: "O preço precisa ser maior que zero",
  capacity_below_occupied: "A lotação não pode ser menor que as vagas ocupadas",
  event_cancelled: "Este evento está cancelado e não pode ser editado nem publicado",
  confirm_required: "Confirme o cancelamento marcando a caixa",
} as const;

export type EventErrorCode = keyof typeof EVENT_ERRORS;

export const EVENT_OK = {
  created: "Evento criado",
  updated: "Evento atualizado",
  published: "Evento publicado",
  cancelled: "Cancelamento realizado",
} as const;

export function eventErrorMessage(code: string | undefined, occupied?: number): string | null {
  if (!code || !(code in EVENT_ERRORS)) return null;
  const msg = EVENT_ERRORS[code as EventErrorCode];
  return code === "capacity_below_occupied" && occupied !== undefined ? `${msg} (${occupied})` : msg;
}

export type EventInput = {
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
};

const MAX_CAPACITY = 100_000;
const MAX_PRICE_CENTS = 100_000_000; // R$ 1.000.000,00

/** "100", "100,5", "100,50", "100.50" -> centavos; null se inválido. */
export function parsePriceToCents(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/^(\d{1,9})(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
  return cents > 0 && cents <= MAX_PRICE_CENTS ? cents : null;
}

/** "AAAA-MM-DDTHH:mm" (datetime-local) interpretado em -03:00; null se inválido. */
export function parseLocalDateTime(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return null;
  const d = new Date(`${s.length === 16 ? `${s}:00` : s}${APP_OFFSET}`);
  if (Number.isNaN(d.getTime())) return null;
  // Rejeita datas "roladas" (ex.: 2026-02-31): o texto precisa bater com a data interpretada.
  const back = new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
  return back === s.slice(0, 16) ? d : null;
}

function parseCapacity(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^\d{1,6}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= 1 && n <= MAX_CAPACITY ? n : null;
}

const text = (raw: unknown) => (typeof raw === "string" ? raw.trim() : "");

/** Valida o formulário de evento (R01). Ordem dos erros: nome, data, local, lotação, preço. */
export function parseEventForm(
  raw: Record<string, unknown>,
  now: Date = new Date(),
): { ok: true; data: EventInput } | { ok: false; error: EventErrorCode } {
  const name = text(raw.name);
  if (!name || name.length > 200) return { ok: false, error: "invalid_name" };
  const startsAt = parseLocalDateTime(raw.startsAt);
  if (!startsAt) return { ok: false, error: "invalid_starts_at" };
  if (startsAt.getTime() <= now.getTime()) return { ok: false, error: "past_starts_at" };
  const venue = text(raw.venue);
  if (!venue || venue.length > 200) return { ok: false, error: "invalid_venue" };
  const capacity = parseCapacity(raw.capacity);
  if (capacity === null) return { ok: false, error: "invalid_capacity" };
  const priceCents = parsePriceToCents(raw.price);
  if (priceCents === null) return { ok: false, error: "invalid_price" };
  return { ok: true, data: { name, venue, startsAt, capacity, priceCents } };
}
