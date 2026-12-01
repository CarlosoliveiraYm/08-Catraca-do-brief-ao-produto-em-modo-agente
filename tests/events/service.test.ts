import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getPool } from "@/lib/db";
import { createEvent, findOwnedEvent, listOrganizerEvents, publishEvent, updateEvent } from "@/lib/events/service";
import type { EventInput } from "@/lib/events/validation";
import { closeTestPool, resetData, testPool } from "../helpers/db";
import { inDays, insertEvent, insertTicket, ORG_A, ORG_B } from "../helpers/fixtures";

const input = (over: Partial<EventInput> = {}): EventInput => ({
  name: "Jazz no Porão",
  venue: "Porão",
  startsAt: inDays(30),
  capacity: 3,
  priceCents: 10000,
  ...over,
});

describe("serviço de eventos (F2)", () => {
  beforeEach(resetData);
  afterAll(async () => {
    await closeTestPool();
    await getPool().end();
  });

  it("AC-F2-03 (R02) todo evento nasce rascunho; publicar leva a published; publicar de novo é no-op", async () => {
    const e = await createEvent(ORG_A, input());
    expect(e.status).toBe("draft");
    expect(e.id).toMatch(/^evt_[a-z2-7]{10}$/);
    const p = await publishEvent(ORG_A, e.id);
    expect(p).toMatchObject({ ok: true, value: { status: "published" } });
    expect(await publishEvent(ORG_A, e.id)).toMatchObject({ ok: true, value: { status: "published" } });
  });

  it("AC-F2-06 (R03) reduzir abaixo das ocupadas é rejeitado; igual e maior são aceitos", async () => {
    const e = await createEvent(ORG_A, input({ capacity: 3 }));
    await insertTicket(e.id, "pending");
    await insertTicket(e.id, "confirmed");
    await insertTicket(e.id, "declined");

    expect(await updateEvent(ORG_A, e.id, input({ capacity: 1 }))).toEqual({
      ok: false,
      error: "capacity_below_occupied",
      occupied: 2,
    });
    expect((await findOwnedEvent(ORG_A, e.id))?.capacity).toBe(3);
    expect(await updateEvent(ORG_A, e.id, input({ capacity: 2 }))).toMatchObject({ ok: true, value: { capacity: 2 } });
    expect(await updateEvent(ORG_A, e.id, input({ capacity: 10 }))).toMatchObject({ ok: true, value: { capacity: 10 } });
  });

  it("AC-F2-07 (R03) mudar o preço não altera ingressos já existentes", async () => {
    const e = await createEvent(ORG_A, input({ priceCents: 10000 }));
    await insertTicket(e.id, "confirmed");
    await updateEvent(ORG_A, e.id, input({ priceCents: 15000 }));
    const { rows } = await testPool().query("SELECT price_cents FROM tickets WHERE event_id = $1", [e.id]);
    expect(rows).toEqual([{ price_cents: 10000 }]);
    expect((await findOwnedEvent(ORG_A, e.id))?.priceCents).toBe(15000);
  });

  it("evento cancelado não pode ser editado nem publicado", async () => {
    const id = await insertEvent({ status: "cancelled" });
    expect(await updateEvent(ORG_A, id, input())).toEqual({ ok: false, error: "event_cancelled" });
    expect(await publishEvent(ORG_A, id)).toEqual({ ok: false, error: "event_cancelled" });
  });

  it("AC-F2-05 (R13) organizador B não encontra, não edita e não publica evento de A", async () => {
    const e = await createEvent(ORG_A, input());
    expect(await findOwnedEvent(ORG_B, e.id)).toBeNull();
    expect(await updateEvent(ORG_B, e.id, input({ name: "Hack" }))).toBeNull();
    expect(await publishEvent(ORG_B, e.id)).toBeNull();
    expect((await findOwnedEvent(ORG_A, e.id))?.status).toBe("draft");
    expect((await findOwnedEvent(ORG_A, e.id))?.name).toBe("Jazz no Porão");
    expect((await listOrganizerEvents(ORG_B)).map((x) => x.id)).not.toContain(e.id);
    expect((await listOrganizerEvents(ORG_A)).map((x) => x.id)).toEqual([e.id]);
  });

  it("INV-1: redução de lotação concorrente com inserção de ingresso é serializada pelo lock", async () => {
    const e = await createEvent(ORG_A, input({ capacity: 2 }));
    await insertTicket(e.id, "confirmed");
    // Uma transação segura o lock do evento; a edição concorrente precisa esperar por ela.
    const holder = await getPool().connect();
    await holder.query("BEGIN");
    await holder.query("SELECT 1 FROM events WHERE id = $1 FOR UPDATE", [e.id]);
    const pending = updateEvent(ORG_A, e.id, input({ capacity: 1 }));
    await new Promise((r) => setTimeout(r, 200));
    await holder.query(
      `INSERT INTO tickets (id, event_id, code, status, price_cents, channel, buyer_email, card_last4)
       VALUES ('tkt_lockedtest', $1, 'LOCKTEST', 'pending', 10000, 'partner', 'x@example.com', '0001')`,
      [e.id],
    );
    await holder.query("COMMIT");
    holder.release();
    // Depois do COMMIT, a edição vê 2 ocupadas e precisa rejeitar a lotação 1.
    expect(await pending).toEqual({ ok: false, error: "capacity_below_occupied", occupied: 2 });
  });
});
