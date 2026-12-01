import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { checkIn } from "@/lib/checkin/service";
import { CHECKIN_MESSAGES } from "@/lib/checkin/messages";
import { resetData, testPool } from "../helpers/db";
import { insertEvent, insertTicket, ORG_B, type TicketStatus } from "../helpers/fixtures";
import { teardownAll } from "../helpers/teardown";

async function ticketRow(id: string) {
  const { rows } = await testPool().query<{ code: string; status: TicketStatus; checkedInAt: Date | null }>(
    `SELECT code, status, checked_in_at AS "checkedInAt" FROM tickets WHERE id = $1`,
    [id],
  );
  return rows[0];
}

async function ticket(eventId: string, status: TicketStatus, checkedIn = false) {
  const id = await insertTicket(eventId, status, { checkedIn });
  const { code } = await ticketRow(id);
  return { id, code };
}

const cancelEvent = (id: string) =>
  testPool().query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [id]);

describe("F5 checkIn (R10)", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it("mensagens exatamente como no brief", () => {
    expect(CHECKIN_MESSAGES).toEqual({
      invalid: "Ingresso inválido para este evento",
      cancelled: "Evento cancelado",
      not_confirmed: "Ingresso não confirmado",
      already_used: "Ingresso já utilizado",
      ok: "Entrada liberada",
    });
  });

  it("AC-F5-01 código inexistente ou de outro evento (inclusive de outro organizador) -> invalid, sem marcar", async () => {
    const e = await insertEvent({ status: "published" });
    const other = await insertEvent({ status: "published" });
    const ofB = await insertEvent({ status: "published", organizerId: ORG_B });
    const t1 = await ticket(other, "confirmed");
    const t2 = await ticket(ofB, "confirmed");
    expect(await checkIn(e, "ZZZZZZZZ")).toBe("invalid");
    expect(await checkIn(e, "")).toBe("invalid");
    expect(await checkIn(e, t1.code)).toBe("invalid");
    expect(await checkIn(e, t2.code)).toBe("invalid");
    expect((await ticketRow(t1.id)).checkedInAt).toBeNull();
    expect((await ticketRow(t2.id)).checkedInAt).toBeNull();
  });

  it("AC-F5-02 evento cancelado -> cancelled, para qualquer status do ingresso deste evento", async () => {
    const e = await insertEvent({ status: "published" });
    const tickets = await Promise.all(
      (["confirmed", "pending", "declined", "cancelled", "refunded"] as const).map((s) => ticket(e, s)),
    );
    await cancelEvent(e);
    for (const t of tickets) expect(await checkIn(e, t.code)).toBe("cancelled");
    for (const t of tickets) expect((await ticketRow(t.id)).checkedInAt).toBeNull();
  });

  it("AC-F5-03 pendente, recusado, cancelado e estornado -> not_confirmed, sem marcar", async () => {
    const e = await insertEvent({ status: "published" });
    for (const s of ["pending", "declined", "cancelled", "refunded"] as const) {
      const t = await ticket(e, s);
      expect(await checkIn(e, t.code)).toBe("not_confirmed");
      expect((await ticketRow(t.id)).checkedInAt).toBeNull();
    }
  });

  it("AC-F5-04 confirmado que já fez check-in -> already_used, sem sobrescrever checked_in_at", async () => {
    const e = await insertEvent({ status: "published" });
    const t = await ticket(e, "confirmed");
    expect(await checkIn(e, t.code)).toBe("ok");
    const first = (await ticketRow(t.id)).checkedInAt;
    expect(await checkIn(e, t.code)).toBe("already_used");
    expect((await ticketRow(t.id)).checkedInAt).toEqual(first);
  });

  it("AC-F5-05 confirmado sem check-in -> ok, marca checked_in_at e mantém status confirmed", async () => {
    const e = await insertEvent({ status: "published" });
    const t = await ticket(e, "confirmed");
    expect(await checkIn(e, t.code)).toBe("ok");
    const row = await ticketRow(t.id);
    expect(row.checkedInAt).not.toBeNull();
    expect(row.status).toBe("confirmed");
  });

  it("AC-F5-06 precedência: outro evento em evento cancelado -> invalid; pendente de cancelado -> cancelled; already_used só para confirmado", async () => {
    const x = await insertEvent({ status: "published" });
    const other = await insertEvent({ status: "published" });
    const foreign = await ticket(other, "confirmed");
    const pending = await ticket(x, "pending");
    const used = await ticket(x, "confirmed", true);
    await cancelEvent(x);
    expect(await checkIn(x, foreign.code)).toBe("invalid");
    expect(await checkIn(x, pending.code)).toBe("cancelled");
    expect(await checkIn(x, used.code)).toBe("cancelled");

    // Estornado/cancelado com checked_in_at (estado anômalo) nunca dá already_used: regra 3 vem antes da 4.
    const e = await insertEvent({ status: "published" });
    const refundedUsed = await ticket(e, "refunded", true);
    expect(await checkIn(e, refundedUsed.code)).toBe("not_confirmed");
  });

  it("AC-F5-06 normalização: minúsculas e espaços nas pontas", async () => {
    const e = await insertEvent({ status: "published" });
    const t = await ticket(e, "confirmed");
    expect(await checkIn(e, `  ${t.code.toLowerCase()}  `)).toBe("ok");
  });

  it("AC-F5-06 concorrência: check-ins simultâneos do mesmo código -> exatamente um ok", async () => {
    for (let round = 0; round < 5; round++) {
      const e = await insertEvent({ status: "published" });
      const t = await ticket(e, "confirmed");
      const results = await Promise.all(Array.from({ length: 10 }, () => checkIn(e, t.code)));
      expect(results.filter((r) => r === "ok")).toHaveLength(1);
      expect(results.filter((r) => r === "already_used")).toHaveLength(9);
    }
  });
});
