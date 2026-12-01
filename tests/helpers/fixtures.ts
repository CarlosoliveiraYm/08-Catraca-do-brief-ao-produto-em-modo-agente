// Fixtures de teste reutilizáveis (F2+). Inserem direto no banco, sem passar pelas regras de negócio.
import { randomBytes } from "node:crypto";
import { testPool } from "./db";

export const ORG_A = "usr_orga000001";
export const ORG_B = "usr_orgb000001";
export const PARTICIPANT = "usr_part000001";

const rand = (n: number) => randomBytes(n).toString("hex").slice(0, n);

export const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

export async function insertEvent(over: {
  organizerId?: string;
  name?: string;
  capacity?: number;
  priceCents?: number;
  status?: "draft" | "published" | "cancelled";
  startsAt?: Date;
} = {}): Promise<string> {
  const id = `evt_${rand(10)}`;
  await testPool().query(
    `INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents, status)
     VALUES ($1, $2, $3, $4, 'Bar Fixture', $5, $6, $7)`,
    [
      id,
      over.organizerId ?? ORG_A,
      over.name ?? `Evento ${id}`,
      over.startsAt ?? inDays(30),
      over.capacity ?? 5,
      over.priceCents ?? 10000,
      over.status ?? "draft",
    ],
  );
  return id;
}

export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

export async function insertTicket(
  eventId: string,
  status: TicketStatus,
  over: { priceCents?: number; checkedIn?: boolean; userId?: string } = {},
): Promise<string> {
  const id = `tkt_${rand(10)}`;
  await testPool().query(
    `INSERT INTO tickets (id, event_id, code, status, price_cents, channel, user_id, buyer_email, card_last4, checked_in_at)
     VALUES ($1, $2, $3, $4,
             COALESCE($5, (SELECT price_cents FROM events WHERE id = $2)),
             'partner', $6, 'fixture@example.com', '0001', CASE WHEN $7 THEN now() END)`,
    [id, eventId, rand(8).toUpperCase(), status, over.priceCents ?? null, over.userId ?? null, over.checkedIn ?? false],
  );
  return id;
}
