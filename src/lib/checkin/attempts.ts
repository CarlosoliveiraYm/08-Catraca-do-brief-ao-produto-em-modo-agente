// Registro das tentativas de check-in (AC-F5-08): a tela da portaria mostra o resultado GRAVADO,
// encontrado por um id imprevisível e só para o mesmo evento e organizador — nunca o que vem na URL.
import { getPool } from "@/lib/db";
import type { CheckinResult } from "./messages";

export type CheckinAttempt = { id: string; code: string; result: CheckinResult; createdAt: Date };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function recordCheckinAttempt(
  eventId: string,
  organizerId: string,
  code: string,
  result: CheckinResult,
): Promise<string> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO checkin_attempts (event_id, organizer_id, code, result) VALUES ($1, $2, $3, $4) RETURNING id`,
    [eventId, organizerId, code, result],
  );
  return rows[0].id;
}

/** null para id ausente/malformado/inexistente ou de outro evento/organizador. */
export async function findCheckinAttempt(
  attemptId: unknown,
  eventId: string,
  organizerId: string,
): Promise<CheckinAttempt | null> {
  if (typeof attemptId !== "string" || !UUID_RE.test(attemptId)) return null;
  const { rows } = await getPool().query<CheckinAttempt>(
    `SELECT id, code, result, created_at AS "createdAt"
       FROM checkin_attempts WHERE id = $1 AND event_id = $2 AND organizer_id = $3`,
    [attemptId, eventId, organizerId],
  );
  return rows[0] ?? null;
}
