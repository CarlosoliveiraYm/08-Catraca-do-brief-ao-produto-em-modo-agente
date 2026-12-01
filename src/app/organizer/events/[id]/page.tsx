import Link from "next/link";
import { requireOrganizer } from "@/lib/auth/guards";
import { getOwnedEventOr404 } from "@/lib/events/page-guards";
import { occupiedSeats } from "@/lib/events/seats";
import { EVENT_STATUS_LABEL } from "@/lib/events/types";
import { EVENT_OK, eventErrorMessage } from "@/lib/events/validation";
import { centsToInput, formatBRL, formatDateTime, toLocalInputValue } from "@/lib/format";
import { getPool } from "@/lib/db";
import { EventForm } from "../event-form";
import { CancelamentoSection } from "./sections/cancelamento";
import { CheckinSection } from "./sections/checkin";
import { PainelSection } from "./sections/painel";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

// Página de gestão do evento (R04). Guard + posse no topo, antes de qualquer saída (R13).
export default async function ManageEventPage({ params, searchParams }: Props) {
  const { id } = await params;
  const user = await requireOrganizer(`/organizer/events/${encodeURIComponent(id)}`);
  const event = await getOwnedEventOr404(user, id);
  const { error, ok, attempt } = await searchParams;
  const occupied = await occupiedSeats(getPool(), event.id);
  // Mensagens vindas da URL só aparecem se forem coerentes com o estado real do evento (AC-F5-08):
  // "event_cancelled" num evento ativo seria uma mensagem falsa (e contém "Evento cancelado", que é
  // a mensagem do check-in).
  const errorMessage = error === "event_cancelled" && event.status !== "cancelled" ? null : eventErrorMessage(error, occupied);
  const okMessage = ok && ok in EVENT_OK ? EVENT_OK[ok as keyof typeof EVENT_OK] : null;
  const cancelled = event.status === "cancelled";

  return (
    <section>
      <p>
        <Link href="/organizer/events">← Meus eventos</Link>
      </p>
      <h1>{event.name}</h1>
      {okMessage && <p role="status" style={{ color: "green" }}>{okMessage}</p>}
      {errorMessage && (
        <p role="alert" style={{ color: "crimson" }}>
          {errorMessage}
        </p>
      )}
      <dl>
        <dt>Status</dt>
        <dd>{EVENT_STATUS_LABEL[event.status]}</dd>
        <dt>Início</dt>
        <dd>{formatDateTime(event.startsAt)}</dd>
        <dt>Local</dt>
        <dd>{event.venue}</dd>
        <dt>Lotação</dt>
        <dd>{event.capacity}</dd>
        <dt>Vagas ocupadas</dt>
        <dd>{occupied}</dd>
        <dt>Preço</dt>
        <dd>{formatBRL(event.priceCents)}</dd>
      </dl>

      {event.status === "draft" && (
        <form method="post" action={`/api/organizer/events/${event.id}/publish`}>
          <button type="submit">Publicar</button>
        </form>
      )}

      {!cancelled && (
        <>
          <h2>Editar evento</h2>
          <EventForm
            action={`/api/organizer/events/${event.id}`}
            submitLabel="Salvar alterações"
            values={{
              name: event.name,
              startsAt: toLocalInputValue(event.startsAt),
              venue: event.venue,
              capacity: String(event.capacity),
              price: centsToInput(event.priceCents),
            }}
          />
        </>
      )}

      <CheckinSection event={event} organizerId={user.id} attemptId={attempt} />
      <PainelSection event={event} />
      <CancelamentoSection event={event} />
    </section>
  );
}
