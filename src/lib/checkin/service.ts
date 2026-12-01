// F5 — check-in por código (R10). A primeira condição verdadeira vence.
import { withTransaction } from "@/lib/db";
import { lockEvent } from "@/lib/events/seats";
import type { TicketStatus } from "@/lib/tickets/types";
import { normalizeCode, type CheckinResult } from "./messages";

/**
 * Faz o check-in do código no evento. Roda em transação com a linha do evento travada (INV-1),
 * então nunca se intercala com o cancelamento (F6). A linha do ingresso também é travada
 * (FOR UPDATE), e a marcação é condicional (checked_in_at IS NULL): check-ins simultâneos do
 * mesmo código geram exatamente um `ok`.
 *
 * A posse do evento (R13) é verificada pelo chamador, antes.
 */
export async function checkIn(eventId: string, rawCode: string): Promise<CheckinResult> {
  const code = normalizeCode(rawCode);
  if (!code) return "invalid";

  return withTransaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    if (!event) return "invalid";

    // 1. código inexistente ou de outro evento
    const { rows } = await tx.query<{ id: string; status: TicketStatus; checkedIn: boolean }>(
      `SELECT id, status, (checked_in_at IS NOT NULL) AS "checkedIn"
         FROM tickets WHERE code = $1 AND event_id = $2 FOR UPDATE`,
      [code, eventId],
    );
    const ticket = rows[0];
    if (!ticket) return "invalid";

    // 2. evento cancelado
    if (event.status === "cancelled") return "cancelled";

    // 3. ingresso não confirmado
    if (ticket.status !== "confirmed") return "not_confirmed";

    // 4. já passou pelo check-in
    if (ticket.checkedIn) return "already_used";

    // 5. entrada liberada (update condicional: check-in não é status)
    const upd = await tx.query(
      "UPDATE tickets SET checked_in_at = now() WHERE id = $1 AND checked_in_at IS NULL",
      [ticket.id],
    );
    return upd.rowCount === 1 ? "ok" : "already_used";
  });
}
