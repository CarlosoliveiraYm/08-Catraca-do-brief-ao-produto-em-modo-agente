// F2.events / F2.ownership — criação, edição, publicação e posse de eventos.
import { getPool, withTransaction } from "@/lib/db";
import { newId } from "@/lib/ids";
import { lockEvent, occupiedSeats } from "./seats";
import { EVENT_COLUMNS, type EventRow } from "./types";
import type { EventErrorCode, EventInput } from "./validation";

export type ServiceResult<T> = { ok: true; value: T } | { ok: false; error: EventErrorCode; occupied?: number };

/** Todo evento nasce rascunho (R02). */
export async function createEvent(organizerId: string, input: EventInput): Promise<EventRow> {
  const { rows } = await getPool().query<EventRow>(
    `INSERT INTO events AS e (id, organizer_id, name, starts_at, venue, capacity, price_cents, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft')
     RETURNING ${EVENT_COLUMNS}`,
    [newId("evt"), organizerId, input.name, input.startsAt, input.venue, input.capacity, input.priceCents],
  );
  return rows[0];
}

/**
 * Edita um evento do organizador (R01 já validado no input; R03 aqui).
 * Transação com o evento travado: a contagem de ocupadas não muda até o COMMIT (INV-1).
 * Retorna null se o evento não existe ou não é do organizador (R13 -> 404 no chamador).
 */
export async function updateEvent(
  organizerId: string,
  eventId: string,
  input: EventInput,
): Promise<ServiceResult<EventRow> | null> {
  return withTransaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    if (!event || event.organizerId !== organizerId) return null;
    if (event.status === "cancelled") return { ok: false, error: "event_cancelled" };
    const occupied = await occupiedSeats(tx, eventId);
    if (input.capacity < occupied) return { ok: false, error: "capacity_below_occupied", occupied };
    const { rows } = await tx.query<EventRow>(
      `UPDATE events AS e SET name = $2, starts_at = $3, venue = $4, capacity = $5, price_cents = $6, updated_at = now()
        WHERE e.id = $1 RETURNING ${EVENT_COLUMNS}`,
      [eventId, input.name, input.startsAt, input.venue, input.capacity, input.priceCents],
    );
    return { ok: true, value: rows[0] };
  });
}

/** draft -> published (R02). Publicar de novo não faz nada. Cancelado é rejeitado. */
export async function publishEvent(organizerId: string, eventId: string): Promise<ServiceResult<EventRow> | null> {
  return withTransaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    if (!event || event.organizerId !== organizerId) return null;
    if (event.status === "cancelled") return { ok: false, error: "event_cancelled" };
    if (event.status === "published") return { ok: true, value: event };
    const { rows } = await tx.query<EventRow>(
      `UPDATE events AS e SET status = 'published', published_at = now(), updated_at = now()
        WHERE e.id = $1 RETURNING ${EVENT_COLUMNS}`,
      [eventId],
    );
    return { ok: true, value: rows[0] };
  });
}

/** Eventos do organizador, mais próximos primeiro (R13: só os dele). */
export async function listOrganizerEvents(organizerId: string): Promise<EventRow[]> {
  const { rows } = await getPool().query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events e WHERE e.organizer_id = $1 ORDER BY e.starts_at, e.created_at`,
    [organizerId],
  );
  return rows;
}

/** Evento só se pertencer ao organizador; senão null (INV-4 / R13). */
export async function findOwnedEvent(organizerId: string, eventId: string): Promise<EventRow | null> {
  const { rows } = await getPool().query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events e WHERE e.id = $1 AND e.organizer_id = $2`,
    [eventId, organizerId],
  );
  return rows[0] ?? null;
}
