import { authorizeOrganizerRequest, seeOther } from "@/lib/auth/guards";
import { createEvent } from "@/lib/events/service";
import { parseEventForm } from "@/lib/events/validation";

const FIELDS = ["name", "startsAt", "venue", "capacity", "price"] as const;

export async function POST(req: Request) {
  const auth = await authorizeOrganizerRequest();
  if ("response" in auth) return auth.response;

  const form = await req.formData();
  const raw = Object.fromEntries(FIELDS.map((f) => [f, form.get(f)]));
  const parsed = parseEventForm(raw);
  if (!parsed.ok) {
    const qs = new URLSearchParams({ error: parsed.error });
    for (const f of FIELDS) if (typeof raw[f] === "string") qs.set(f, raw[f] as string);
    return seeOther(`/organizer/events/new?${qs.toString()}`);
  }
  const event = await createEvent(auth.user.id, parsed.data);
  return seeOther(`/organizer/events/${event.id}?ok=created`);
}
