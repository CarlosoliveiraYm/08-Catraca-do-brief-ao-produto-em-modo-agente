export type EventStatus = "draft" | "published" | "cancelled";

export type EventRow = {
  id: string;
  organizerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
  status: EventStatus;
};

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  draft: "Rascunho",
  published: "Publicado",
  cancelled: "Cancelado",
};

/** Colunas SQL -> EventRow (use em SELECT ... FROM events e). */
export const EVENT_COLUMNS = `e.id, e.organizer_id AS "organizerId", e.name, e.starts_at AS "startsAt", e.venue,
  e.capacity, e.price_cents AS "priceCents", e.status`;
