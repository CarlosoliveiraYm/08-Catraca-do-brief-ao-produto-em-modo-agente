// F2.seats — fonte única de R05 e do lock de INV-1. F3 (compra) e F6 (cancelamento) DEVEM usar estes helpers.
import type { PoolClient } from "pg";
import { EVENT_COLUMNS, type EventRow } from "./types";

type Queryable = Pick<PoolClient, "query">;

/** Status que ocupam vaga (R05). */
export const OCCUPYING_STATUSES = ["pending", "confirmed"] as const;

/**
 * Trava a linha do evento até o fim da transação (SELECT ... FOR UPDATE).
 * Toda operação que cria ingresso, muda lotação ou cancela o evento chama isto primeiro,
 * dentro de withTransaction — assim essas operações no mesmo evento são serializadas.
 */
export async function lockEvent(tx: PoolClient, eventId: string): Promise<EventRow | null> {
  const { rows } = await tx.query<EventRow>(`SELECT ${EVENT_COLUMNS} FROM events e WHERE e.id = $1 FOR UPDATE`, [
    eventId,
  ]);
  return rows[0] ?? null;
}

/** Vagas ocupadas = ingressos pending + confirmed (R05). */
export async function occupiedSeats(db: Queryable, eventId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')",
    [eventId],
  );
  return rows[0].n;
}

/** Vagas disponíveis = lotação − ocupadas; 0 em evento cancelado (R05). */
export function availableSeats(event: Pick<EventRow, "capacity" | "status">, occupied: number): number {
  if (event.status === "cancelled") return 0;
  return Math.max(0, event.capacity - occupied);
}
