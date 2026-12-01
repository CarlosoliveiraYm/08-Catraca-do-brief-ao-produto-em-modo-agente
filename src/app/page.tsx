import Link from "next/link";
import { listEventsOnSale } from "@/lib/events/catalog";
import { formatBRL, formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

// Vitrine (F3): só eventos publicados e não cancelados (R02), com vagas disponíveis (R05).
export default async function Vitrine({ searchParams }: Props) {
  const { error } = await searchParams;
  const events = await listEventsOnSale();
  return (
    <section>
      <h1>Eventos</h1>
      {error === "event_not_available" && (
        <p role="alert" style={{ color: "crimson" }}>
          Este evento não está à venda
        </p>
      )}
      {events.length === 0 ? (
        <p>Nenhum evento à venda no momento.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>
          {events.map((e) => (
            <li key={e.id} style={{ border: "1px solid #ddd", padding: 12 }}>
              <h2 style={{ margin: 0 }}>
                <Link href={`/events/${e.id}`}>{e.name}</Link>
              </h2>
              <p style={{ margin: "4px 0" }}>
                {`${formatDateTime(e.startsAt)} · ${e.venue}`}
              </p>
              <p style={{ margin: "4px 0" }}>
                {`${formatBRL(e.priceCents)} · Vagas disponíveis: ${e.availableSeats}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
