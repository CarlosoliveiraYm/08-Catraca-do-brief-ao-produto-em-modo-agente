// F3.tickets — consultas de ingresso consumidas por F4 (API), F5 (check-in) e "Meus ingressos".
import { getPool } from "@/lib/db";
import { TICKET_COLUMNS, type Ticket } from "./types";

export async function getTicket(id: string): Promise<Ticket | null> {
  const { rows } = await getPool().query<Ticket>(`SELECT ${TICKET_COLUMNS} FROM tickets t WHERE t.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function getTicketByCode(code: string): Promise<Ticket | null> {
  const { rows } = await getPool().query<Ticket>(`SELECT ${TICKET_COLUMNS} FROM tickets t WHERE t.code = $1`, [
    code.trim().toUpperCase(),
  ]);
  return rows[0] ?? null;
}

export type UserTicket = Ticket & { eventName: string; eventStartsAt: Date };

/** Ingressos do participante (só dele), mais recentes primeiro. */
export async function listUserTickets(userId: string): Promise<UserTicket[]> {
  const { rows } = await getPool().query<UserTicket>(
    `SELECT ${TICKET_COLUMNS}, e.name AS "eventName", e.starts_at AS "eventStartsAt"
       FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.user_id = $1
      ORDER BY t.created_at DESC`,
    [userId],
  );
  return rows;
}
