import { notFound } from "next/navigation";
import type { User } from "@/lib/auth/service";
import { findOwnedEvent } from "./service";
import type { EventRow } from "./types";

/** Para páginas em /organizer/events/{id}: evento de outro organizador (ou inexistente) -> 404 (R13). */
export async function getOwnedEventOr404(user: User, eventId: string): Promise<EventRow> {
  const event = await findOwnedEvent(user.id, eventId);
  if (!event) notFound();
  return event;
}
