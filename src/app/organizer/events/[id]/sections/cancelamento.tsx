import type { EventRow } from "@/lib/events/types";

// Seção reservada para a F6 (Cancelamento). A F6 substitui o conteúdo, mantendo id="cancelamento".
export function CancelamentoSection({ event }: { event: EventRow }) {
  void event;
  return (
    <section id="cancelamento">
      <h2>Cancelamento</h2>
      <p>Em breve.</p>
    </section>
  );
}
