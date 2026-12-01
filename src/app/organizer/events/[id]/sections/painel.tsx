import type { EventRow } from "@/lib/events/types";

// Seção reservada para a F7 (Painel). A F7 substitui o conteúdo, mantendo id="painel".
export function PainelSection({ event }: { event: EventRow }) {
  void event;
  return (
    <section id="painel">
      <h2>Painel</h2>
      <p>Em breve.</p>
    </section>
  );
}
