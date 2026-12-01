// F4 — GET /api/partner/tickets/{id} (spec 2.5): ingresso de qualquer canal (vitrine ou API).
import { json, partnerError, requirePartnerKey } from "@/lib/partner/http";
import { getTicket } from "@/lib/tickets/queries";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const denied = requirePartnerKey(req);
  if (denied) return denied;

  const { id } = await params;
  const ticket = await getTicket(id);
  if (!ticket) return partnerError(404, "ticket_not_found");

  return json(200, {
    ticketId: ticket.id,
    code: ticket.code,
    eventId: ticket.eventId,
    status: ticket.status,
    checkedIn: ticket.checkedIn === true,
  });
}
