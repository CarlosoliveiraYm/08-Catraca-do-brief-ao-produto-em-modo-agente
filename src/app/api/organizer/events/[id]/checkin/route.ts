import { authorizeOrganizerRequest, notFoundResponse, seeOther } from "@/lib/auth/guards";
import { recordCheckinAttempt } from "@/lib/checkin/attempts";
import { normalizeCode } from "@/lib/checkin/messages";
import { checkIn } from "@/lib/checkin/service";
import { findOwnedEvent } from "@/lib/events/service";
import { readForm } from "@/lib/http/form";

type Ctx = { params: Promise<{ id: string }> };

// F5 — check-in na porta (R10). Só o dono do evento (R13): outro organizador recebe 404.
export async function POST(req: Request, { params }: Ctx) {
  const auth = await authorizeOrganizerRequest();
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const owned = await findOwnedEvent(auth.user.id, id);
  if (!owned) return notFoundResponse();

  const form = await readForm(req);
  const code = normalizeCode(form.get("code"));
  const result = await checkIn(owned.id, code);
  // A tentativa é gravada; a página exibe o resultado a partir deste registro (AC-F5-08).
  const attempt = await recordCheckinAttempt(owned.id, auth.user.id, code, result);

  // `checkin` fica na URL só como informação para scripts; a tela NÃO o usa para exibir a mensagem.
  const qs = new URLSearchParams({ checkin: result, attempt });
  return seeOther(`/organizer/events/${encodeURIComponent(owned.id)}?${qs.toString()}`);
}
