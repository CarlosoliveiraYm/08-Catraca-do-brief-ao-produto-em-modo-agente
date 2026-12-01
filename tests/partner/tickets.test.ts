import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/partner/events/[id]/purchases/route";
import { GET } from "@/app/api/partner/tickets/[id]/route";
import { startGatewayWorker } from "@/lib/gateway/worker";
import { purchaseTicket } from "@/lib/tickets/purchase";
import { resetData } from "../helpers/db";
import { PARTICIPANT, insertEvent, insertTicket } from "../helpers/fixtures";
import { teardownAll, waitFor } from "../helpers/teardown";

const KEY = process.env.PARTNER_API_KEY!;

const getTicket = (id: string, headers: Record<string, string> = { "X-Api-Key": KEY }) =>
  GET(new Request(`http://test/api/partner/tickets/${id}`, { headers }), { params: Promise.resolve({ id }) });

describe("GET /api/partner/tickets/{id}", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F4-01 sem chave, chave vazia ou errada -> 401, mesmo para ingresso inexistente", async () => {
    const ev = await insertEvent({ status: "published" });
    const t = await insertTicket(ev, "confirmed");
    for (const id of [t, "tkt_qualquer"]) {
      for (const headers of [{}, { "X-Api-Key": "" }, { "X-Api-Key": "errada" }] as Record<string, string>[]) {
        const res = await getTicket(id, headers);
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: "unauthorized" });
      }
    }
  });

  it("AC-F4-04 formato exato {ticketId, code, eventId, status, checkedIn} para cada status", async () => {
    const ev = await insertEvent({ status: "published", capacity: 10 });
    for (const status of ["pending", "confirmed", "declined", "cancelled", "refunded"] as const) {
      const id = await insertTicket(ev, status);
      const res = await getTicket(id);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/json");
      const body = await res.json();
      expect(Object.keys(body).sort()).toEqual(["checkedIn", "code", "eventId", "status", "ticketId"]);
      expect(body).toMatchObject({ ticketId: id, eventId: ev, status, checkedIn: false });
    }
    const checked = await insertTicket(ev, "confirmed", { checkedIn: true });
    expect((await (await getTicket(checked)).json()).checkedIn).toBe(true);
  });

  it("AC-F4-04 ingresso comprado na vitrine é consultável e reflete o gateway", async () => {
    await startGatewayWorker();
    const ev = await insertEvent({ status: "published" });
    const web = await purchaseTicket({
      eventId: ev,
      channel: "web",
      userId: PARTICIPANT,
      buyerEmail: "participante@catraca.dev",
      cardNumber: "4000000000000002",
    });
    if (!web.ok) throw new Error("compra na vitrine falhou");
    const first = await (await getTicket(web.ticket.id)).json();
    expect(first).toEqual({ ticketId: web.ticket.id, code: web.ticket.code, eventId: ev, status: "pending", checkedIn: false });
    const final = await waitFor(
      async () => (await getTicket(web.ticket.id)).json(),
      (b) => b.status !== "pending",
    );
    expect(final.status).toBe("declined");
  });

  it("AC-F4-04 compra pela API vira confirmed na consulta", async () => {
    await startGatewayWorker();
    const ev = await insertEvent({ status: "published" });
    const res = await POST(
      new Request(`http://test/api/partner/events/${ev}/purchases`, {
        method: "POST",
        headers: { "X-Api-Key": KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ buyerEmail: "t@example.com", cardNumber: "4000000000000001" }),
      }),
      { params: Promise.resolve({ id: ev }) },
    );
    const { ticketId } = await res.json();
    const final = await waitFor(
      async () => (await getTicket(ticketId)).json(),
      (b) => b.status !== "pending",
    );
    expect(final).toMatchObject({ ticketId, eventId: ev, status: "confirmed", checkedIn: false });
  });

  it("AC-F4-04 ingresso inexistente -> 404 {error:ticket_not_found}", async () => {
    const res = await getTicket("tkt_naoexiste");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "ticket_not_found" });
  });
});
