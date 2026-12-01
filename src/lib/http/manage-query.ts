// Normalização da URL da página de gestão (/organizer/events/{id}).
// O Next.js ecoa os parâmetros da URL no payload RSC embutido no HTML (<script>). Para que nenhum
// texto livre vindo da URL apareça na página (ex.: ?checkin=Entrada%20liberada), só passam
// parâmetros conhecidos com valores de uma lista fechada; o resto é descartado (AC-F5-08).
// Módulo puro (sem banco): roda no middleware.
import { CHECKIN_MESSAGES } from "@/lib/checkin/messages";
import { EVENT_ERRORS, EVENT_OK } from "@/lib/events/validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inKeys = (obj: object) => (v: string) => Object.prototype.hasOwnProperty.call(obj, v);

const ALLOWED: Record<string, (v: string) => boolean> = {
  ok: inKeys(EVENT_OK),
  error: inKeys(EVENT_ERRORS),
  checkin: inKeys(CHECKIN_MESSAGES),
  attempt: (v) => UUID_RE.test(v),
};

/** Devolve a query canônica, ou null se a atual já é canônica (nada a fazer). */
export function canonicalManageQuery(search: URLSearchParams): URLSearchParams | null {
  const clean = new URLSearchParams();
  for (const [key, valid] of Object.entries(ALLOWED)) {
    const values = search.getAll(key);
    if (values.length === 1 && valid(values[0])) clean.set(key, values[0]);
  }
  const same =
    [...search.keys()].length === [...clean.keys()].length &&
    [...clean.entries()].every(([k, v]) => search.getAll(k).length === 1 && search.get(k) === v);
  return same ? null : clean;
}

/** /organizer/events/{id} (exceto /organizer/events/new). */
export function isManagePath(pathname: string): boolean {
  const m = pathname.match(/^\/organizer\/events\/([^/]+)\/?$/);
  return Boolean(m && m[1] !== "new");
}
