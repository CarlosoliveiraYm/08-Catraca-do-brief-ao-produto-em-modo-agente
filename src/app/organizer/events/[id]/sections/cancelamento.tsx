import type { EventRow } from "@/lib/events/types";

// Cancelamento (F6 / R11). Os textos evitam a frase exata "Evento cancelado", que é a mensagem
// do check-in (R10) — assim ela só aparece na página quando é a resposta do check-in.
export function CancelamentoSection({ event }: { event: EventRow }) {
  return (
    <section id="cancelamento">
      <h2>Cancelamento</h2>
      {event.status === "cancelled" ? (
        <p>
          <strong>Este evento foi cancelado. O cancelamento é irreversível.</strong>
        </p>
      ) : (
        <form method="post" action={`/api/organizer/events/${event.id}/cancel`} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
          <p>
            Cancelar retira o evento da vitrine e da API, estorna os ingressos confirmados e cancela os pendentes.
          </p>
          <label>
            <input type="checkbox" name="confirm" value="yes" required /> Confirmo o cancelamento (irreversível)
          </label>
          <button type="submit">Cancelar evento</button>
        </form>
      )}
    </section>
  );
}
