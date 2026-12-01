import { authorizeOrganizerRequest, notFoundResponse, seeOther } from "@/lib/auth/guards";
import { normalizeCode } from "@/lib/checkin/messages";
import { checkIn } from "@/lib/checkin/service";
import { findOwnedEvent } from "@/lib/events/service";

type Ctx = { params: Promise<{ id: string }> };

// F5 — check-in na porta (R10). Só o dono do evento (R13): outro organizador recebe 404.
export async function POST(req: Request, { params }: Ctx) {
  const auth = await authorizeOrganizerRequest();
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const owned = await findOwnedEvent(auth.user.id, id);
  if (!owned) return notFoundResponse();

  const form = await req.formData().catch(() => null);
  const code = normalizeCode(form?.get("code"));
  const result = await checkIn(owned.id, code);

  const qs = new URLSearchParams({ checkin: result, code });
  return seeOther(`/organizer/events/${encodeURIComponent(owned.id)}?${qs.toString()}`);
}
