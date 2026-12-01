import { requireParticipant } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { listUserTickets } from "@/lib/tickets/queries";
import { TICKET_STATUS_LABEL } from "@/lib/tickets/types";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

// "Meus ingressos" (R09): evento, status (rótulo) e código de cada ingresso do participante logado.
export default async function MyTicketsPage({ searchParams }: Props) {
  const user = await requireParticipant("/me/tickets");
  const { ok } = await searchParams;
  const tickets = await listUserTickets(user.id);
  return (
    <section>
      <h1>Meus ingressos</h1>
      {ok === "purchased" && (
        <p role="status" style={{ color: "green" }}>
          Compra registrada! Recarregue a página para ver a confirmação.
        </p>
      )}
      {tickets.length === 0 ? (
        <p>Você ainda não comprou ingressos.</p>
      ) : (
        <table cellPadding={6}>
          <thead>
            <tr>
              <th align="left">Evento</th>
              <th align="left">Data</th>
              <th align="left">Status</th>
              <th align="left">Código</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t.id}>
                <td>{t.eventName}</td>
                <td>{formatDateTime(t.eventStartsAt)}</td>
                <td>{TICKET_STATUS_LABEL[t.status]}</td>
                <td>
                  <code>{t.code}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
