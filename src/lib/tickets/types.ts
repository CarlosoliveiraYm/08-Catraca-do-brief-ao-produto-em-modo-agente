export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";
export type Channel = "web" | "partner";

/** Rótulos exatamente como no brief (UI). Na API vai o valor (chave). */
export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  pending: "pendente",
  confirmed: "confirmado",
  declined: "recusado",
  cancelled: "cancelado",
  refunded: "estornado",
};

export type Ticket = {
  id: string;
  eventId: string;
  code: string;
  status: TicketStatus;
  priceCents: number;
  channel: Channel;
  userId: string | null;
  buyerEmail: string;
  checkedIn: boolean;
  createdAt: Date;
};

export const TICKET_COLUMNS = `t.id, t.event_id AS "eventId", t.code, t.status, t.price_cents AS "priceCents",
  t.channel, t.user_id AS "userId", t.buyer_email AS "buyerEmail",
  (t.checked_in_at IS NOT NULL) AS "checkedIn", t.created_at AS "createdAt"`;
