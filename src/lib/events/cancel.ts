// F6 — cancelamento irreversível (R11). Transição ATÔMICA do evento e dos ingressos, sob o mesmo lock
// usado por compra, edição e check-in (INV-1): nenhuma compra "escapa" do cancelamento.
import { withTransaction } from "@/lib/db";
import { lockEvent } from "./seats";

export type CancelResult = { ok: true; alreadyCancelled: boolean; refunded: number; cancelled: number };

/** null = inexistente ou de outro organizador (R13 -> 404). Cancelar de novo é no-op. */
export async function cancelEvent(organizerId: string, eventId: string): Promise<CancelResult | null> {
  return withTransaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    if (!event || event.organizerId !== organizerId) return null;
    if (event.status === "cancelled") return { ok: true, alreadyCancelled: true, refunded: 0, cancelled: 0 };

    await tx.query(
      "UPDATE events SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1",
      [eventId],
    );
    // confirmado -> estornado; pendente -> cancelado. Síncrono (P8): bem dentro dos 10 s da R11.
    // A resposta do gateway que chegar depois não muda nada: applyGatewayResult só altera 'pending' (INV-2).
    const { rows } = await tx.query<{ status: string; n: number }>(
      `WITH changed AS (
         UPDATE tickets
            SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END,
                resolved_at = COALESCE(resolved_at, now()), updated_at = now()
          WHERE event_id = $1 AND status IN ('pending', 'confirmed')
          RETURNING status)
       SELECT status, count(*)::int AS n FROM changed GROUP BY status`,
      [eventId],
    );
    const count = (s: string) => rows.find((r) => r.status === s)?.n ?? 0;
    return { ok: true, alreadyCancelled: false, refunded: count("refunded"), cancelled: count("cancelled") };
  });
}
