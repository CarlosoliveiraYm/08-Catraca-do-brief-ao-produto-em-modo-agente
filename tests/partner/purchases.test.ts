import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/partner/events/[id]/purchases/route";
import { resetData, testPool } from "../helpers/db";
import { insertEvent, insertTicket } from "../helpers/fixtures";
import { teardownAll } from "../helpers/teardown";

const KEY = process.env.PARTNER_API_KEY!;
const OK_CARD = "4000000000000001";

function buy(eventId: string, body: unknown, headers: Record<string, string> = { "X-Api-Key": KEY }) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const req = new Request(`http://test/api/partner/events/${eventId}/purchases`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: raw,
  });
  return POST(req, { params: Promise.resolve({ id: eventId }) });
}

const card = (cardNumber: unknown, buyerEmail: unknown = "t@example.com") => ({ buyerEmail, cardNumber });
const countTickets = async () =>
  (await testPool().query<{ n: number }>("SELECT count(*)::int AS n FROM tickets")).rows[0].n;

async function expectError(res: Response, status: number, error: string) {
  expect({ status: res.status, body: await res.json() }).toEqual({ status, body: { error } });
}

describe("POST /api/partner/events/{id}/purchases", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F4-01 sem chave, chave vazia ou errada -> 401, mesmo para evento inexistente, sem criar ingresso", async () => {
    const ev = await insertEvent({ status: "published" });
    for (const id of [ev, "evt_qualquer"]) {
      for (const headers of [{}, { "X-Api-Key": "" }, { "X-Api-Key": "errada" }] as Record<string, string>[]) {
        await expectError(await buy(id, card(OK_CARD), headers), 401, "unauthorized");
      }
    }
    expect(await countTickets()).toBe(0);
  });

  it("AC-F4-03 compra válida -> 202 {ticketId, code, status:pending}, canal partner, sem conta, ocupa vaga", async () => {
    const ev = await insertEvent({ status: "published", capacity: 2, priceCents: 7700 });
    const res = await buy(ev, card(OK_CARD, "T@Example.com"));
    expect(res.status).toBe(202);
    expect(res.headers.get("content-type")).toBe("application/json");
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["code", "status", "ticketId"]);
    expect(body.status).toBe("pending");
    expect(body.ticketId).toMatch(/^tkt_/);
    expect(body.code).toMatch(/^[A-Z0-9]{8}$/);

    const { rows } = await testPool().query(
      "SELECT channel, user_id, buyer_email, price_cents, event_id, code FROM tickets WHERE id = $1",
      [body.ticketId],
    );
    expect(rows[0]).toEqual({
      channel: "partner",
      user_id: null,
      buyer_email: "t@example.com",
      price_cents: 7700,
      event_id: ev,
      code: body.code,
    });
  });

  it("AC-F4-03 corpo inválido -> 422 invalid_request, sem criar ingresso", async () => {
    const ev = await insertEvent({ status: "published" });
    const bodies: unknown[] = [
      card("123"),
      card("40000000000000011"),
      card("400000000000000a"),
      { cardNumber: OK_CARD },
      { buyerEmail: "t@example.com" },
      card(OK_CARD, "x"),
      card(4000000000000001),
      card(OK_CARD, 42),
      "isto não é json",
      "",
      "null",
      "[]",
      '"texto"',
    ];
    for (const b of bodies) await expectError(await buy(ev, b), 422, "invalid_request");
    expect(await countTickets()).toBe(0);
  });

  it("AC-F4-03 evento inexistente, rascunho ou cancelado -> 404 event_not_available", async () => {
    const draft = await insertEvent({ status: "draft" });
    const cancelled = await insertEvent({ status: "cancelled" });
    for (const id of ["evt_naoexiste", draft, cancelled]) {
      await expectError(await buy(id, card(OK_CARD)), 404, "event_not_available");
    }
    expect(await countTickets()).toBe(0);
  });

  it("AC-F4-03 lotado -> 409 sold_out; pendente ocupa vaga e recusado/cancelado não", async () => {
    const ev = await insertEvent({ status: "published", capacity: 1 });
    await insertTicket(ev, "declined");
    await insertTicket(ev, "cancelled");
    expect((await buy(ev, card(OK_CARD))).status).toBe(202);
    await expectError(await buy(ev, card(OK_CARD)), 409, "sold_out");
  });

  it("AC-F4-03 ordem dos erros: corpo antes do evento, evento antes da vaga", async () => {
    const draft = await insertEvent({ status: "draft" });
    await expectError(await buy(draft, card("123")), 422, "invalid_request");
    await expectError(await buy("evt_naoexiste", "não json"), 422, "invalid_request");

    const full = await insertEvent({ status: "published", capacity: 1 });
    await insertTicket(full, "confirmed");
    await expectError(await buy(full, card("123")), 422, "invalid_request");
    await expectError(await buy(full, card(OK_CARD)), 409, "sold_out");

    // lotado e cancelado: o evento indisponível vem antes da vaga
    const fullCancelled = await insertEvent({ status: "cancelled", capacity: 1 });
    await insertTicket(fullCancelled, "confirmed");
    await expectError(await buy(fullCancelled, card(OK_CARD)), 404, "event_not_available");
  });

  it("AC-F4-05 rajada: 30 POSTs simultâneos pelo handler em lotação 5 -> exatamente 5×202 e 25×409, em 2 eventos novos", async () => {
    for (let round = 1; round <= 2; round++) {
      const ev = await insertEvent({ status: "published", capacity: 5 });
      const responses = await Promise.all(
        Array.from({ length: 30 }, (_, i) => buy(ev, card(OK_CARD, `carga${i}@example.com`))),
      );
      const codes = responses.map((r) => r.status);
      expect({
        round,
        c202: codes.filter((c) => c === 202).length,
        c409: codes.filter((c) => c === 409).length,
      }).toEqual({ round, c202: 5, c409: 25 });
      for (const r of responses.filter((r) => r.status === 409)) expect(await r.json()).toEqual({ error: "sold_out" });
      const { rows } = await testPool().query<{ n: number }>(
        "SELECT count(*)::int AS n FROM tickets WHERE event_id = $1",
        [ev],
      );
      expect(rows[0].n).toBe(5);
    }
  });
});
