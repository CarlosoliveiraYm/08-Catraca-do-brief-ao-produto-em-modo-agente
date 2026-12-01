// F4 — GET /api/partner/events (spec 2.3): só eventos à venda (R02), com vagas (R05), formato fixo do brief.
import { listEventsOnSale } from "@/lib/events/catalog";
import { toIsoWithOffset } from "@/lib/format";
import { json, requirePartnerKey } from "@/lib/partner/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requirePartnerKey(req);
  if (denied) return denied;

  const events = await listEventsOnSale();
  return json(
    200,
    events.map((e) => ({
      id: e.id,
      name: e.name,
      startsAt: toIsoWithOffset(e.startsAt),
      priceCents: e.priceCents,
      availableSeats: e.availableSeats,
    })),
  );
}
