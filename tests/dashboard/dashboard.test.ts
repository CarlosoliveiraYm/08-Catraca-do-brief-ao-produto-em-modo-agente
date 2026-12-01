import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as partnerBuy } from "@/app/api/partner/events/[id]/purchases/route";
import { checkIn } from "@/lib/checkin/service";
import { getDashboard } from "@/lib/dashboard/service";
import { startGatewayWorker } from "@/lib/gateway/worker";
import { purchaseTicket } from "@/lib/tickets/purchase";
import { resetData, testPool } from "../helpers/db";
import { insertEvent, insertTicket, PARTICIPANT } from "../helpers/fixtures";
import { teardownAll, waitFor } from "../helpers/teardown";

const eventRow = async (id: string) =>
  (await testPool().query("SELECT id, capacity, status FROM events WHERE id = $1", [id])).rows[0];
const dash = async (id: string) => getDashboard(await eventRow(id));
const pendingCount = async (id: string) =>
  (await testPool().query<{ n: number }>("SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status = 'pending'", [id])).rows[0].n;

const webBuy = (eventId: string, cardNumber: string) =>
  purchaseTicket({ eventId, channel: "web", userId: PARTICIPANT, buyerEmail: "participante@catraca.dev", cardNumber });
const apiBuy = (eventId: string, cardNumber: string) =>
  partnerBuy(
    new Request(`http://test/api/partner/events/${eventId}/purchases`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": process.env.PARTNER_API_KEY! },
      body: JSON.stringify({ buyerEmail: "api@example.com", cardNumber }),
    }),
    { params: Promise.resolve({ id: eventId }) },
  );

describe("painel do evento (F7 / R12)", () => {
  beforeAll(async () => {
    await startGatewayWorker();
  });
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F7-01 AC-F7-03 cada número vem do estado atual dos ingressos (todos os status)", async () => {
    const e = await insertEvent({ status: "published", capacity: 10, priceCents: 5000 });
    await insertTicket(e, "confirmed");
    await insertTicket(e, "confirmed", { checkedIn: true });
    await insertTicket(e, "pending");
    await insertTicket(e, "pending");
    await insertTicket(e, "declined");
    await insertTicket(e, "cancelled");
    await insertTicket(e, "refunded");
    await insertTicket(e, "refunded", { checkedIn: true }); // estornado com check-in não conta em Check-ins
    expect(await dash(e)).toEqual({
      confirmed: 2, // inclui o que já fez check-in
      pending: 2,
      checkins: 1,
      available: 6, // 10 − (2 confirmados + 2 pendentes)
      revenueCents: 10000,
      refunded: 2,
    });
  });

  it("AC-F7-02 receita soma o preço de CADA compra; estornados, recusados, cancelados e pendentes ficam fora", async () => {
    const e = await insertEvent({ status: "published", capacity: 10, priceCents: 15000 });
    await insertTicket(e, "confirmed", { priceCents: 10000 });
    await insertTicket(e, "confirmed", { priceCents: 10000 });
    await insertTicket(e, "confirmed", { priceCents: 15000 });
    await insertTicket(e, "refunded", { priceCents: 99900 });
    await insertTicket(e, "declined", { priceCents: 99900 });
    await insertTicket(e, "cancelled", { priceCents: 99900 });
    await insertTicket(e, "pending", { priceCents: 99900 });
    expect((await dash(e)).revenueCents).toBe(35000);
  });

  it("AC-F7-03 evento cancelado: vagas disponíveis 0, receita 0, estornados contados", async () => {
    const e = await insertEvent({ status: "cancelled", capacity: 5 });
    await insertTicket(e, "refunded");
    await insertTicket(e, "refunded", { checkedIn: true });
    await insertTicket(e, "cancelled");
    expect(await dash(e)).toEqual({ confirmed: 0, pending: 0, checkins: 0, available: 0, revenueCents: 0, refunded: 2 });
  });

  it("XC-F3-F7-01 XC-F4-F7-01 compras reais da vitrine e da API, com gateway e mudança de preço (fluxo, passos 5–9)", async () => {
    const e = await insertEvent({ status: "published", capacity: 2, priceCents: 10000 });
    expect((await webBuy(e, "4000000000000001")).ok).toBe(true);
    expect((await apiBuy(e, "4000000000000004")).status).toBe(202);
    expect(await dash(e)).toMatchObject({ pending: 2, available: 0, revenueCents: 0 });
    await waitFor(() => pendingCount(e), (n) => n === 0);
    expect(await dash(e)).toMatchObject({ confirmed: 1, pending: 0, available: 1, revenueCents: 10000 });

    expect((await apiBuy(e, "4000000000000001")).status).toBe(202);
    await testPool().query("UPDATE events SET capacity = 3, price_cents = 15000 WHERE id = $1", [e]);
    expect((await apiBuy(e, "4000000000000001")).status).toBe(202);
    await waitFor(() => pendingCount(e), (n) => n === 0);
    expect(await dash(e)).toEqual({ confirmed: 3, pending: 0, checkins: 0, available: 0, revenueCents: 35000, refunded: 0 });
  });

  it("XC-F5-F7-01 check-in real aumenta Check-ins sem mudar Confirmados; tentativas rejeitadas não contam", async () => {
    const e = await insertEvent({ status: "published", capacity: 5 });
    const ok = await webBuy(e, "4000000000000001");
    if (!ok.ok) throw new Error("compra falhou");
    // pendente de fixture: nos gates o gateway é escalado (0,01) e um cartão lento resolveria em ~0,4 s
    const pendId = await insertTicket(e, "pending");
    const pendCode = (await testPool().query("SELECT code FROM tickets WHERE id = $1", [pendId])).rows[0].code;
    await waitFor(async () => (await dash(e)).confirmed, (n) => n === 1);

    expect(await checkIn(e, ok.ticket.code)).toBe("ok");
    expect(await dash(e)).toMatchObject({ confirmed: 1, checkins: 1 });
    expect(await checkIn(e, ok.ticket.code)).toBe("already_used");
    expect(await checkIn(e, "ZZZZZZZZ")).toBe("invalid");
    expect(await checkIn(e, pendCode)).toBe("not_confirmed");
    expect(await dash(e)).toMatchObject({ confirmed: 1, checkins: 1 });
  });
});
