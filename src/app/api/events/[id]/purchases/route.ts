import { accessDecision, loginUrl } from "@/lib/auth/access";
import { getCurrentUser, notFoundResponse, seeOther } from "@/lib/auth/guards";
import { purchaseTicket } from "@/lib/tickets/purchase";
import { readForm } from "@/lib/http/form";

type Ctx = { params: Promise<{ id: string }> };

// Compra pela vitrine: só participante logado (P7). Usa o MESMO serviço da API de parceiros.
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const eventPage = `/events/${encodeURIComponent(id)}`;
  const user = await getCurrentUser();
  const decision = accessDecision(user, "participant");
  if (decision === "login") return seeOther(loginUrl(eventPage));
  if (decision === "not_found" || !user) return notFoundResponse();

  const form = await readForm(req);
  const rawCard = form.get("cardNumber");
  const cardNumber = typeof rawCard === "string" ? rawCard.replace(/[\s-]/g, "") : rawCard;

  const result = await purchaseTicket({
    eventId: id,
    channel: "web",
    userId: user.id,
    buyerEmail: user.email,
    cardNumber,
  });
  if (result.ok) return seeOther("/me/tickets?ok=purchased");
  if (result.error === "invalid_request") return seeOther(`${eventPage}?error=invalid_card`);
  if (result.error === "sold_out") return seeOther(`${eventPage}?error=sold_out`);
  return seeOther("/?error=event_not_available");
}
