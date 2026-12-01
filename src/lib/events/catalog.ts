// F2.catalog — eventos à venda (R02) com vagas disponíveis (R05). Consumido pela vitrine (F3) e pela API (F4).
import { getPool } from "@/lib/db";
import { availableSeats } from "./seats";
import { EVENT_COLUMNS, type EventRow } from "./types";

export type EventOnSale = EventRow & { occupied: number; availableSeats: number };

const ON_SALE_SQL = `
  SELECT ${EVENT_COLUMNS},
         (SELECT count(*)::int FROM tickets t
           WHERE t.event_id = e.id AND t.status IN ('pending', 'confirmed')) AS occupied
    FROM events e
   WHERE e.status = 'published'`;

const withSeats = (row: EventRow & { occupied: number }): EventOnSale => ({
  ...row,
  availableSeats: availableSeats(row, row.occupied),
});

/** Só eventos publicados (o status 'cancelled' exclui automaticamente), por data de início. */
export async function listEventsOnSale(): Promise<EventOnSale[]> {
  const { rows } = await getPool().query<EventRow & { occupied: number }>(
    `${ON_SALE_SQL} ORDER BY e.starts_at, e.created_at`,
  );
  return rows.map(withSeats);
}

/** Um evento à venda pelo id; null se não existe, é rascunho ou está cancelado. */
export async function getEventOnSale(eventId: string): Promise<EventOnSale | null> {
  const { rows } = await getPool().query<EventRow & { occupied: number }>(`${ON_SALE_SQL} AND e.id = $1`, [eventId]);
  return rows[0] ? withSeats(rows[0]) : null;
}
