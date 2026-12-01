import { requireOrganizer } from "@/lib/auth/guards";
import { eventErrorMessage } from "@/lib/events/validation";
import { EventForm } from "../event-form";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function NewEventPage({ searchParams }: Props) {
  await requireOrganizer("/organizer/events/new");
  const { error, ...values } = await searchParams;
  const message = eventErrorMessage(error);
  return (
    <section>
      <h1>Novo evento</h1>
      {message && (
        <p role="alert" style={{ color: "crimson" }}>
          {message}
        </p>
      )}
      <EventForm action="/api/organizer/events" values={values} submitLabel="Criar evento" />
    </section>
  );
}
