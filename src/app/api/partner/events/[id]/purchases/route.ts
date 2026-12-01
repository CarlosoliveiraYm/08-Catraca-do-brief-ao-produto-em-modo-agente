// F4 — POST /api/partner/events/{id}/purchases (spec 2.4). Usa o MESMO serviço de compra da vitrine (F3.purchase);
// a ordem dos erros (422 -> 404 -> 409) é garantida pelo serviço.
import { json, partnerError, requirePartnerKey } from "@/lib/partner/http";
import { purchaseTicket } from "@/lib/tickets/purchase";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    return body !== null && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request, { params }: Ctx) {
  const denied = requirePartnerKey(req);
  if (denied) return denied;

  const body = await readBody(req);
  if (!body) return partnerError(422, "invalid_request");

  const { id } = await params;
  // Os valores vão como vieram: o serviço exige string (cardNumber numérico -> invalid_request).
  const result = await purchaseTicket({
    eventId: id,
    channel: "partner",
    userId: null, // P5: compra de parceiro não se vincula a conta
    buyerEmail: body.buyerEmail,
    cardNumber: body.cardNumber,
  });

  if (result.ok) return json(202, { ticketId: result.ticket.id, code: result.ticket.code, status: "pending" });
  if (result.error === "invalid_request") return partnerError(422, "invalid_request");
  if (result.error === "sold_out") return partnerError(409, "sold_out");
  return partnerError(404, "event_not_available");
}
