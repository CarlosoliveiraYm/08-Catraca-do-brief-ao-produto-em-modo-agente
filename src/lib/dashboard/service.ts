// Painel do evento (R12): tudo calculado do estado ATUAL dos ingressos, sem contadores paralelos.
// Vitrine e API entram igualmente (mesma tabela). Estorno nunca é receita.
import { getPool } from "@/lib/db";
import { availableSeats } from "@/lib/events/seats";
import type { EventRow } from "@/lib/events/types";

export type Dashboard = {
  confirmed: number; // confirmados, inclusive os que já fizeram check-in
  pending: number;
  checkins: number; // confirmados com check-in
  available: number; // R05 (0 em evento cancelado)
  revenueCents: number; // soma do price_cents (preço da compra) dos confirmados
  refunded: number;
};

export async function getDashboard(event: Pick<EventRow, "id" | "capacity" | "status">): Promise<Dashboard> {
  const { rows } = await getPool().query<{
    confirmed: number;
    pending: number;
    checkins: number;
    refunded: number;
    revenue_cents: number;
  }>(
    `SELECT count(*) FILTER (WHERE status = 'confirmed')::int                               AS confirmed,
            count(*) FILTER (WHERE status = 'pending')::int                                 AS pending,
            count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL)::int AS checkins,
            count(*) FILTER (WHERE status = 'refunded')::int                                AS refunded,
            COALESCE(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::int          AS revenue_cents
       FROM tickets WHERE event_id = $1`,
    [event.id],
  );
  const r = rows[0];
  return {
    confirmed: r.confirmed,
    pending: r.pending,
    checkins: r.checkins,
    available: availableSeats(event, r.confirmed + r.pending),
    revenueCents: r.revenue_cents,
    refunded: r.refunded,
  };
}
