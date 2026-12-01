import { requireOrganizer } from "@/lib/auth/guards";

// Lista de eventos do organizador. Conteúdo implementado na F2 (docs/features/F2-eventos).
export default async function OrganizerEventsPage() {
  await requireOrganizer("/organizer/events");
  return (
    <section>
      <h1>Meus eventos</h1>
      <p>Nenhum evento ainda.</p>
    </section>
  );
}
