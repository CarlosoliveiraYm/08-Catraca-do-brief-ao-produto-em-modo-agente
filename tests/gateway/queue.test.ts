import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applyGatewayResult } from "@/lib/gateway/queue";
import { startGatewayWorker } from "@/lib/gateway/worker";
import { purchaseTicket } from "@/lib/tickets/purchase";
import { resetData, testPool } from "../helpers/db";
import { insertEvent, insertTicket } from "../helpers/fixtures";
import { teardownAll, waitFor } from "../helpers/teardown";

const statusOf = async (id: string) =>
  (await testPool().query<{ status: string }>("SELECT status FROM tickets WHERE id = $1", [id])).rows[0]?.status;

describe("resposta assíncrona do gateway (F3.gateway)", () => {
  beforeAll(async () => {
    await startGatewayWorker();
  });
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F3-10 (R11) resultado do gateway só altera ingresso pending; tardio não sobrescreve cancelled/refunded", async () => {
    const e = await insertEvent({ status: "published" });
    const pending = await insertTicket(e, "pending");
    const cancelled = await insertTicket(e, "cancelled");
    const refunded = await insertTicket(e, "refunded");

    expect(await applyGatewayResult(cancelled, true)).toBe(false);
    expect(await applyGatewayResult(refunded, false)).toBe(false);
    expect(await statusOf(cancelled)).toBe("cancelled");
    expect(await statusOf(refunded)).toBe("refunded");

    expect(await applyGatewayResult(pending, true)).toBe(true);
    expect(await statusOf(pending)).toBe("confirmed");
    // idempotente: uma retentativa (ou resposta duplicada) não muda nada
    expect(await applyGatewayResult(pending, false)).toBe(false);
    expect(await statusOf(pending)).toBe("confirmed");
  });

  it("AC-F3-10 job real do worker não altera ingresso cancelado antes da resposta", async () => {
    const e = await insertEvent({ status: "published" });
    const r = await purchaseTicket({ eventId: e, channel: "partner", buyerEmail: "a@example.com", cardNumber: "4000000000000003" });
    if (!r.ok) throw new Error(r.error);
    await testPool().query("UPDATE tickets SET status = 'cancelled' WHERE id = $1", [r.ticket.id]);
    // escala 0,01: o job do cartão 0003 roda em ~0,3–0,4 s; espera bem mais que isso
    await new Promise((res) => setTimeout(res, 2000));
    expect(await statusOf(r.ticket.id)).toBe("cancelled");
  });

  it("AC-F3-03 (R08) o worker aplica a resposta: 0001 confirma, 0002/0004/outros recusam, 0003 confirma", async () => {
    const e = await insertEvent({ status: "published", capacity: 10 });
    const cards = { "0001": "confirmed", "0002": "declined", "0003": "confirmed", "0004": "declined", "0009": "declined" };
    const ids: Record<string, string> = {};
    for (const suffix of Object.keys(cards)) {
      const r = await purchaseTicket({ eventId: e, channel: "partner", buyerEmail: "a@example.com", cardNumber: `400000000000${suffix}` });
      if (!r.ok) throw new Error(r.error);
      expect(r.ticket.status).toBe("pending");
      ids[suffix] = r.ticket.id;
    }
    for (const [suffix, expected] of Object.entries(cards)) {
      expect(await waitFor(() => statusOf(ids[suffix]), (s) => s !== "pending")).toBe(expected);
    }
  });
});
