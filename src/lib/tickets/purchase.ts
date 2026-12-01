// F3.purchase — serviço ÚNICO de compra (vitrine e API de parceiros). R05, R06, R07, R08, INV-1, INV-3.
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { lockEvent, occupiedSeats } from "@/lib/events/seats";
import { enqueueGatewayResponse, getBoss } from "@/lib/gateway/queue";
import { simulateGateway } from "@/lib/gateway/simulator";
import { newId } from "@/lib/ids";
import type { Channel } from "./types";

export type PurchaseError = "invalid_request" | "event_not_available" | "sold_out";
export type PurchaseInput = {
  eventId: string;
  channel: Channel;
  userId?: string | null;
  buyerEmail: unknown;
  cardNumber: unknown;
};
export type PurchaseResult =
  | { ok: true; ticket: { id: string; code: string; status: "pending"; eventId: string } }
  | { ok: false; error: PurchaseError };

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem I, O, 0, 1
export const CODE_LENGTH = 8;

export function newTicketCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

const requestSchema = z.object({
  buyerEmail: z.string().trim().toLowerCase().email(),
  cardNumber: z.string().regex(/^\d{16}$/),
});

/**
 * Ordem de verificação (brief): invalid_request -> event_not_available -> sold_out.
 * A compra nasce pending, ocupa vaga e responde sem esperar o gateway (R06).
 */
export async function purchaseTicket(input: PurchaseInput): Promise<PurchaseResult> {
  const parsed = requestSchema.safeParse({ buyerEmail: input.buyerEmail, cardNumber: input.cardNumber });
  if (!parsed.success) return { ok: false, error: "invalid_request" }; // antes de criar qualquer linha
  const { buyerEmail, cardNumber } = parsed.data;
  await getBoss(); // garante a fila pronta ANTES de pegar o lock do evento

  return withTransaction<PurchaseResult>(async (tx) => {
    // INV-1: trava o evento; compras do mesmo evento são serializadas até o COMMIT.
    const event = await lockEvent(tx, input.eventId);
    if (!event || event.status !== "published") return { ok: false, error: "event_not_available" };
    if ((await occupiedSeats(tx, event.id)) >= event.capacity) return { ok: false, error: "sold_out" };

    const id = newId("tkt");
    let code: string | null = null;
    for (let attempt = 0; attempt < 5 && !code; attempt++) {
      const { rows } = await tx.query<{ code: string }>(
        `INSERT INTO tickets (id, event_id, code, status, price_cents, channel, user_id, buyer_email, card_last4)
         VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8)
         ON CONFLICT (code) DO NOTHING
         RETURNING code`,
        [id, event.id, newTicketCode(), event.priceCents, input.channel, input.userId ?? null, buyerEmail, cardNumber.slice(-4)],
      );
      code = rows[0]?.code ?? null;
    }
    if (!code) throw new Error("não foi possível gerar um código de ingresso único");

    await enqueueGatewayResponse(tx, id, simulateGateway(cardNumber));
    return { ok: true, ticket: { id, code, status: "pending", eventId: event.id } };
  });
}
