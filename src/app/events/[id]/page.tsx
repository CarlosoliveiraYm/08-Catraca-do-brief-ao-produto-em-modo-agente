import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guards";
import { getEventOnSale } from "@/lib/events/catalog";
import { formatBRL, formatDateTime } from "@/lib/format";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

const PURCHASE_ERRORS: Record<string, string> = {
  invalid_card: "O número do cartão precisa ter 16 dígitos",
  sold_out: "Ingressos esgotados",
};

// Página pública do evento com a compra (F3). Fora da venda (rascunho/cancelado/inexistente) -> 404.
export default async function EventPage({ params, searchParams }: Props) {
  const { id } = await params;
  const event = await getEventOnSale(id);
  if (!event) notFound();
  const { error } = await searchParams;
  const user = await getCurrentUser();
  const soldOut = event.availableSeats === 0;
  const errorMessage = error ? PURCHASE_ERRORS[error] : undefined;

  return (
    <section>
      <h1>{event.name}</h1>
      <p>
        {`${formatDateTime(event.startsAt)} · ${event.venue}`}
      </p>
      <p>
        {`${formatBRL(event.priceCents)} · Vagas disponíveis: ${event.availableSeats}`}
      </p>
      {errorMessage && !(soldOut && error === "sold_out") && (
        <p role="alert" style={{ color: "crimson" }}>
          {errorMessage}
        </p>
      )}
      {soldOut ? (
        <p role="status">
          <strong>Ingressos esgotados</strong>
        </p>
      ) : !user ? (
        <p>
          <Link href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`}>Entre para comprar</Link>
        </p>
      ) : user.role !== "participant" ? (
        <p>Entre como participante para comprar</p>
      ) : (
        <form method="post" action={`/api/events/${event.id}/purchases`} style={{ display: "grid", gap: 8, maxWidth: 360 }}>
          <label>
            Número do cartão (16 dígitos)
            <input name="cardNumber" inputMode="numeric" required placeholder="4000000000000001" style={{ display: "block", width: "100%" }} />
          </label>
          <button type="submit">Comprar ingresso</button>
        </form>
      )}
    </section>
  );
}
