import { authorizeOrganizerRequest, notFoundResponse, seeOther } from "@/lib/auth/guards";
import { cancelEvent } from "@/lib/events/cancel";
import { findOwnedEvent } from "@/lib/events/service";
import { readForm } from "@/lib/http/form";

type Ctx = { params: Promise<{ id: string }> };

// Cancelamento (F6). Posse antes de tudo: evento alheio -> 404 sem dado (R13).
export async function POST(req: Request, { params }: Ctx) {
  const auth = await authorizeOrganizerRequest();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  if (!(await findOwnedEvent(auth.user.id, id))) return notFoundResponse();

  const page = `/organizer/events/${encodeURIComponent(id)}`;
  const form = await readForm(req);
  if (form.get("confirm") !== "yes") return seeOther(`${page}?error=confirm_required`);

  const result = await cancelEvent(auth.user.id, id);
  if (!result) return notFoundResponse();
  return seeOther(`${page}?ok=cancelled`);
}
