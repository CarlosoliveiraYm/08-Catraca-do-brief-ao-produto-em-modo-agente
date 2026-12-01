import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { occupiedSeats } from "@/lib/events/seats";
import { applyGatewayResult } from "@/lib/gateway/queue";
import { newTicketCode, purchaseTicket } from "@/lib/tickets/purchase";
import { listUserTickets } from "@/lib/tickets/queries";
import { resetData, testPool } from "../helpers/db";
import { insertEvent, PARTICIPANT } from "../helpers/fixtures";
import { teardownAll } from "../helpers/teardown";

const buy = (eventId: string, over: Record<string, unknown> = {}) =>
  purchaseTicket({ eventId, channel: "web", userId: PARTICIPANT, buyerEmail: "participante@catraca.dev", cardNumber: "4000000000000001", ...over });

const ticketCount = async () => (await testPool().query<{ n: number }>("SELECT count(*)::int AS n FROM tickets")).rows[0].n;

describe("serviço de compra (F3.purchase)", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F3-02 (R06) compra nasce pending, com código, preço vigente, canal e só os 4 últimos dígitos", async () => {
    const e = await insertEvent({ status: "published", priceCents: 12345 });
    const started = Date.now();
    const r = await buy(e);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(r).toMatchObject({ ok: true, ticket: { status: "pending", eventId: e } });
    if (!r.ok) return;
    expect(r.ticket.id).toMatch(/^tkt_[a-z2-7]{10}$/);
    expect(r.ticket.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const { rows } = await testPool().query("SELECT * FROM tickets WHERE id = $1", [r.ticket.id]);
    expect(rows[0]).toMatchObject({ status: "pending", price_cents: 12345, channel: "web", user_id: PARTICIPANT, card_last4: "0001" });
  });

  it.each([
    [{ cardNumber: "123" }],
    [{ cardNumber: "40000000000000011" }],
    [{ cardNumber: "400000000000000a" }],
    [{ cardNumber: undefined }],
    [{ buyerEmail: "nao-e-email" }],
    [{ buyerEmail: undefined }],
  ])("AC-F3-04 %j -> invalid_request sem criar ingresso", async (over) => {
    const e = await insertEvent({ status: "published" });
    expect(await buy(e, over)).toEqual({ ok: false, error: "invalid_request" });
    expect(await ticketCount()).toBe(0);
  });

  it("ordem de erros: invalid_request vem antes de event_not_available", async () => {
    expect(await buy("evt_naoexiste", { cardNumber: "1" })).toEqual({ ok: false, error: "invalid_request" });
  });

  it.each(["draft", "cancelled"] as const)("AC-F3-01 (R02) evento %s -> event_not_available", async (status) => {
    const e = await insertEvent({ status });
    expect(await buy(e)).toEqual({ ok: false, error: "event_not_available" });
    expect(await buy("evt_naoexiste")).toEqual({ ok: false, error: "event_not_available" });
    expect(await ticketCount()).toBe(0);
  });

  it("AC-F3-05 (R05, R08) pending ocupa a vaga; recusa libera; sem vaga -> sold_out", async () => {
    const e = await insertEvent({ status: "published", capacity: 1 });
    const first = await buy(e, { cardNumber: "4000000000000004" });
    expect(first.ok).toBe(true);
    expect(await buy(e)).toEqual({ ok: false, error: "sold_out" });
    expect(await occupiedSeats(testPool(), e)).toBe(1);
    if (first.ok) await applyGatewayResult(first.ticket.id, false); // gateway recusa
    expect(await occupiedSeats(testPool(), e)).toBe(0);
    expect((await buy(e)).ok).toBe(true);
  });

  it("AC-F3-09 (R03) o ingresso grava o preço vigente no momento da compra", async () => {
    const e = await insertEvent({ status: "published", priceCents: 10000 });
    await buy(e);
    await testPool().query("UPDATE events SET price_cents = 15000 WHERE id = $1", [e]);
    await buy(e);
    const { rows } = await testPool().query("SELECT price_cents FROM tickets WHERE event_id = $1 ORDER BY created_at", [e]);
    expect(rows.map((r) => r.price_cents)).toEqual([10000, 15000]);
  });

  it("AC-F3-08 (R09) listUserTickets traz só os ingressos do usuário, com nome do evento", async () => {
    const e = await insertEvent({ status: "published", name: "Jazz" });
    await buy(e);
    await purchaseTicket({ eventId: e, channel: "partner", buyerEmail: "participante@catraca.dev", cardNumber: "4000000000000001" });
    const mine = await listUserTickets(PARTICIPANT);
    expect(mine).toHaveLength(1); // a compra da API não se vincula à conta (P5)
    expect(mine[0]).toMatchObject({ eventName: "Jazz", status: "pending" });
  });

  it("códigos de ingresso: 8 caracteres do alfabeto sem ambiguidade", () => {
    const codes = new Set(Array.from({ length: 2000 }, newTicketCode));
    expect(codes.size).toBe(2000);
    for (const c of codes) expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });
});
