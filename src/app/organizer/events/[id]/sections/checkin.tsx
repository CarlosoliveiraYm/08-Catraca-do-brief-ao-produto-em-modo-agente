import type { EventRow } from "@/lib/events/types";

// Seção reservada para a F5 (Check-in). A F5 substitui o conteúdo, mantendo id="checkin".
export function CheckinSection({ event }: { event: EventRow }) {
  void event;
  return (
    <section id="checkin">
      <h2>Check-in</h2>
      <p>Em breve.</p>
    </section>
  );
}
