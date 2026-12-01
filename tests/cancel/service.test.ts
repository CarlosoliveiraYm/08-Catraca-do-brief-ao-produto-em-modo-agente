import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as apiListEvents } from "@/app/api/partner/events/route";
import { POST as apiBuy } from "@/app/api/partner/events/[id]/purchases/route";
import { GET as apiTicket } from "@/app/api/partner/tickets/[id]/route";
import { checkIn } from "@/lib/checkin/service";
import { getDashboard } from "@/lib/dashboard/service";
import { cancelEvent } from "@/lib/events/cancel";
import { getEventOnSale, listEventsOnSale } from "@/lib/events/catalog";
import { publishEvent, updateEvent } from "@/lib/events/service";
import { startGatewayWorker } from "@/lib/gateway/worker";
import { purchaseTicket } from "@/lib/tickets/purchase";
import { listUserTickets } from "@/lib/tickets/queries";
import { resetData, testPool } from "../helpers/db";
import { inDays, insertEvent, insertTicket, ORG_A, ORG_B, PARTICIPANT } from "../helpers/fixtures";
import { teardownAll, waitFor } from "../helpers/teardown";

const KEY = process.env.PARTNER_API_KEY!;
const statuses = async (eventId: string) =>
  (await testPool().query<{ status: string }>("SELECT status FROM tickets WHERE event_id = $1 ORDER BY created_at", [eventId])).rows.map((r) => r.status);
const eventStatus = async (id: string) => (await testPool().query("SELECT status FROM events WHERE id = $1", [id])).rows[0].status;
const codeOf = async (ticketId: string) => (await testPool().query("SELECT code FROM tickets WHERE id = $1", [ticketId])).rows[0].code;
const buyApi = (eventId: string, cardNumber = "4000000000000001") =>
  apiBuy(
    new Request(`http://test/api/partner/events/${eventId}/purchases`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": KEY },
      body: JSON.stringify({ buyerEmail: "c@example.com", cardNumber }),
    }),
    { params: Promise.resolve({ id: eventId }) },
  );
const input = { name: "X", venue: "Y", startsAt: inDays(30), capacity: 5, priceCents: 1000 };

describe("cancelamento (F6 / R11)", () => {
  beforeAll(async () => {
    await startGatewayWorker();
  });
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F6-01 publicado: confirmados -> refunded, pendentes -> cancelled, recusados intactos; repetir é no-op", async () => {
    const e = await insertEvent({ status: "published", capacity: 10 });
    await insertTicket(e, "confirmed");
    await insertTicket(e, "confirmed", { checkedIn: true });
    await insertTicket(e, "pending");
    await insertTicket(e, "declined");
    expect(await cancelEvent(ORG_A, e)).toEqual({ ok: true, alreadyCancelled: false, refunded: 2, cancelled: 1 });
    expect(await eventStatus(e)).toBe("cancelled");
    expect((await statuses(e)).sort()).toEqual(["cancelled", "declined", "refunded", "refunded"]);
    expect(await cancelEvent(ORG_A, e)).toEqual({ ok: true, alreadyCancelled: true, refunded: 0, cancelled: 0 });
    expect((await statuses(e)).sort()).toEqual(["cancelled", "declined", "refunded", "refunded"]);
  });

  it("AC-F6-01 rascunho também pode ser cancelado (P1)", async () => {
    const e = await insertEvent({ status: "draft" });
    expect(await cancelEvent(ORG_A, e)).toMatchObject({ ok: true, alreadyCancelled: false });
    expect(await eventStatus(e)).toBe("cancelled");
  });

  it("AC-F6-02 XC-F2-F6-01 depois do cancelamento não há edição nem republicação", async () => {
    const e = await insertEvent({ status: "published" });
    await cancelEvent(ORG_A, e);
    expect(await updateEvent(ORG_A, e, input)).toEqual({ ok: false, error: "event_cancelled" });
    expect(await publishEvent(ORG_A, e)).toEqual({ ok: false, error: "event_cancelled" });
    expect(await eventStatus(e)).toBe("cancelled");
  });

  it("AC-F6-04 outro organizador não cancela (null -> 404) e nada muda", async () => {
    const e = await insertEvent({ status: "published", organizerId: ORG_A });
    await insertTicket(e, "confirmed");
    expect(await cancelEvent(ORG_B, e)).toBeNull();
    expect(await eventStatus(e)).toBe("published");
    expect(await statuses(e)).toEqual(["confirmed"]);
  });

  it("AC-F6-03 compras simultâneas com cancelamento no meio: nenhum ingresso termina pending/confirmed", async () => {
    for (let round = 0; round < 5; round++) {
      const e = await insertEvent({ status: "published", capacity: 20 });
      const buys = Array.from({ length: 30 }, (_, i) =>
        purchaseTicket({ eventId: e, channel: "partner", buyerEmail: `r${i}@example.com`, cardNumber: "4000000000000001" }),
      );
      const cancel = new Promise((r) => setTimeout(r, round * 2)).then(() => cancelEvent(ORG_A, e));
      const [results] = await Promise.all([Promise.all(buys), cancel]);
      const ok = results.filter((r) => r.ok).length;
      for (const r of results) if (!r.ok) expect(["event_not_available", "sold_out"]).toContain(r.error);
      const st = await statuses(e);
      expect(st.length).toBe(ok); // toda compra aceita virou ingresso...
      expect(st.filter((s) => s === "pending" || s === "confirmed")).toEqual([]); // ...e nenhum sobreviveu
      await new Promise((r) => setTimeout(r, 300)); // respostas do gateway (escala 0,01) chegam depois
      expect((await statuses(e)).filter((s) => s === "pending" || s === "confirmed")).toEqual([]);
    }
  });

  it("AC-F6-03 XC-F3-F6-01 resposta tardia do worker real não altera ingresso cancelado nem estornado", { timeout: 30000 }, async () => {
    const e = await insertEvent({ status: "published", capacity: 5 });
    // confirmado de fixture (vira estornado) + compra lenta real (0003: job agendado para ~0,3–0,4 s, escalado)
    const confirmedId = await insertTicket(e, "confirmed");
    const slow = await purchaseTicket({ eventId: e, channel: "partner", buyerEmail: "s@example.com", cardNumber: "4000000000000003" });
    if (!slow.ok) throw new Error("compra falhou");
    await cancelEvent(ORG_A, e); // antes da resposta do gateway
    // espera o job do 0003 rodar de fato (pode haver fila de testes anteriores no worker)
    const jobState = async () =>
      (await testPool().query("SELECT state FROM pgboss.job WHERE data->>'ticketId' = $1", [slow.ticket.id])).rows.map((r) => r.state);
    expect(await waitFor(jobState, (st) => st[0] === "completed", 20000)).toEqual(["completed"]); // a resposta chegou...
    const { rows } = await testPool().query("SELECT id, status FROM tickets WHERE event_id = $1", [e]);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.status]))).toEqual({
      [slow.ticket.id]: "cancelled", // ...e foi ignorada (INV-2)
      [confirmedId]: "refunded",
    });
  });

  it("XC-F3-F6-01 sai da vitrine; compra pela vitrine recusada; Meus ingressos mostra estornado/cancelado", async () => {
    const e = await insertEvent({ status: "published", name: "Show Cancelado" });
    await insertTicket(e, "confirmed", { userId: PARTICIPANT });
    await insertTicket(e, "pending", { userId: PARTICIPANT });
    await cancelEvent(ORG_A, e);
    expect((await listEventsOnSale()).map((x) => x.id)).not.toContain(e);
    expect(await getEventOnSale(e)).toBeNull();
    expect(await purchaseTicket({ eventId: e, channel: "web", userId: PARTICIPANT, buyerEmail: "participante@catraca.dev", cardNumber: "4000000000000001" })).toEqual({ ok: false, error: "event_not_available" });
    expect((await listUserTickets(PARTICIPANT)).map((t) => t.status).sort()).toEqual(["cancelled", "refunded"]);
  });

  it("XC-F4-F6-01 sai da listagem da API; compra 404 event_not_available; consulta mostra refunded/cancelled", async () => {
    const e = await insertEvent({ status: "published", capacity: 5 });
    const t1 = await insertTicket(e, "confirmed");
    const t2 = await insertTicket(e, "pending");
    await cancelEvent(ORG_A, e);
    const list = await (await apiListEvents(new Request("http://test/api/partner/events", { headers: { "X-Api-Key": KEY } }))).json();
    expect(list.map((x: { id: string }) => x.id)).not.toContain(e);
    const res = await buyApi(e);
    expect({ status: res.status, body: await res.json() }).toEqual({ status: 404, body: { error: "event_not_available" } });
    for (const [id, status] of [[t1, "refunded"], [t2, "cancelled"]]) {
      const r = await apiTicket(new Request(`http://test/api/partner/tickets/${id}`, { headers: { "X-Api-Key": KEY } }), { params: Promise.resolve({ id }) });
      expect((await r.json()).status).toBe(status);
    }
  });

  it("XC-F5-F6-01 check-in em evento cancelado: código do evento -> cancelled; código de outro evento -> invalid", async () => {
    const e = await insertEvent({ status: "published" });
    const other = await insertEvent({ status: "published" });
    const mine = await codeOf(await insertTicket(e, "confirmed"));
    const foreign = await codeOf(await insertTicket(other, "confirmed"));
    await cancelEvent(ORG_A, e);
    expect(await checkIn(e, mine)).toBe("cancelled");
    expect(await checkIn(e, foreign)).toBe("invalid");
  });

  it("XC-F7-F6-01 painel depois do cancelamento: zerado, com os estornados contados", async () => {
    const e = await insertEvent({ status: "published", capacity: 5, priceCents: 5000 });
    await insertTicket(e, "confirmed", { checkedIn: true });
    await insertTicket(e, "confirmed");
    await insertTicket(e, "pending");
    await cancelEvent(ORG_A, e);
    const ev = (await testPool().query("SELECT id, capacity, status FROM events WHERE id = $1", [e])).rows[0];
    expect(await getDashboard(ev)).toEqual({ confirmed: 0, pending: 0, checkins: 0, available: 0, revenueCents: 0, refunded: 2 });
  });
});
