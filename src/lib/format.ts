// Formatação de datas e dinheiro. Fuso do produto: America/Sao_Paulo (offset fixo -03:00, sem horário de verão).
export const APP_TZ = "America/Sao_Paulo";
export const APP_OFFSET = "-03:00";
const OFFSET_MS = -3 * 60 * 60 * 1000;

const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Ex.: "05/12/2026, 21:00" (sempre no fuso do produto). */
export function formatDateTime(d: Date): string {
  return dateTimeFmt.format(d);
}

/** Valor para <input type="datetime-local">: "AAAA-MM-DDTHH:mm" no fuso do produto. */
export function toLocalInputValue(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 16);
}

/** ISO 8601 com offset do produto, ex.: "2026-12-05T21:00:00-03:00" (formato do exemplo da API). */
export function toIsoWithOffset(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 19) + APP_OFFSET;
}

/** "R$ 1.234,50" com espaço comum (o Intl usa NBSP, o que quebra comparações de texto). */
export function formatBRL(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const centavos = (abs % 100).toString().padStart(2, "0");
  return `${negative ? "-" : ""}R$ ${reais},${centavos}`;
}

/** Valor em reais para preencher formulário: 15000 -> "150,00". */
export function centsToInput(cents: number): string {
  return `${Math.floor(cents / 100)},${(cents % 100).toString().padStart(2, "0")}`;
}
