import Link from "next/link";
import { requireOrganizer } from "@/lib/auth/guards";
import { listOrganizerEvents } from "@/lib/events/service";
import { EVENT_STATUS_LABEL } from "@/lib/events/types";
import { formatBRL, formatDateTime } from "@/lib/format";

// Lista SÓ os eventos do organizador logado (R13).
export default async function OrganizerEventsPage() {
  const user = await requireOrganizer("/organizer/events");
  const events = await listOrganizerEvents(user.id);
  return (
    <section>
      <h1>Meus eventos</h1>
      <p>
        <Link href="/organizer/events/new">Novo evento</Link>
      </p>
      {events.length === 0 ? (
        <p>Nenhum evento ainda.</p>
      ) : (
        <table cellPadding={6}>
          <thead>
            <tr>
              <th align="left">Evento</th>
              <th align="left">Início</th>
              <th align="left">Status</th>
              <th align="right">Lotação</th>
              <th align="right">Preço</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td>
                  <Link href={`/organizer/events/${e.id}`}>{e.name}</Link>
                </td>
                <td>{formatDateTime(e.startsAt)}</td>
                <td>{EVENT_STATUS_LABEL[e.status]}</td>
                <td align="right">{e.capacity}</td>
                <td align="right">{formatBRL(e.priceCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
