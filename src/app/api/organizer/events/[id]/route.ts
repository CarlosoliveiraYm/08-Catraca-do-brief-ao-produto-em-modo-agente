import { authorizeOrganizerRequest, notFoundResponse, seeOther } from "@/lib/auth/guards";
import { findOwnedEvent, updateEvent } from "@/lib/events/service";
import { parseEventForm } from "@/lib/events/validation";
import { readForm } from "@/lib/http/form";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const auth = await authorizeOrganizerRequest();
  if ("response" in auth) return auth.response;
  const { id } = await params;

  // Posse antes de qualquer validação: evento alheio responde 404 sem revelar nada (R13).
  const owned = await findOwnedEvent(auth.user.id, id);
  if (!owned) return notFoundResponse();
  const page = `/organizer/events/${encodeURIComponent(id)}`;
  if (owned.status === "cancelled") return seeOther(`${page}?error=event_cancelled`);

  const form = await readForm(req);
  const parsed = parseEventForm({
    name: form.get("name"),
    startsAt: form.get("startsAt"),
    venue: form.get("venue"),
    capacity: form.get("capacity"),
    price: form.get("price"),
  });
  if (!parsed.ok) return seeOther(`${page}?error=${parsed.error}`);

  const result = await updateEvent(auth.user.id, id, parsed.data);
  if (!result) return notFoundResponse();
  if (!result.ok) return seeOther(`${page}?error=${result.error}`);
  return seeOther(`${page}?ok=updated`);
}
