import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { occupiedSeats } from "@/lib/events/seats";
import { purchaseTicket } from "@/lib/tickets/purchase";
import { resetData, testPool } from "../helpers/db";
import { insertEvent } from "../helpers/fixtures";
import { teardownAll } from "../helpers/teardown";

const ROUNDS = 5;
const BURST = 30;
const CAPACITY = 5;

describe("R07 sob concorrência", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it(`AC-F3-07 ${BURST} compras simultâneas em lotação ${CAPACITY} -> exatamente ${CAPACITY} ok e ${BURST - CAPACITY} sold_out, em ${ROUNDS} eventos novos`, async () => {
    for (let round = 1; round <= ROUNDS; round++) {
      const eventId = await insertEvent({ status: "published", capacity: CAPACITY });
      const results = await Promise.all(
        Array.from({ length: BURST }, (_, i) =>
          purchaseTicket({ eventId, channel: "partner", buyerEmail: `carga${i}@example.com`, cardNumber: "4000000000000001" }),
        ),
      );
      const ok = results.filter((r) => r.ok).length;
      const soldOut = results.filter((r) => !r.ok && r.error === "sold_out").length;
      expect({ round, ok, soldOut }).toEqual({ round, ok: CAPACITY, soldOut: BURST - CAPACITY });
      expect(await occupiedSeats(testPool(), eventId)).toBe(CAPACITY);
      const { rows } = await testPool().query<{ n: number }>("SELECT count(*)::int AS n FROM tickets WHERE event_id = $1", [eventId]);
      expect(rows[0].n).toBe(CAPACITY);
    }
  });

  it("AC-F3-07 rajadas simultâneas em eventos diferentes não se misturam nem se bloqueiam", async () => {
    const events = await Promise.all([1, 2, 3].map(() => insertEvent({ status: "published", capacity: CAPACITY })));
    const results = await Promise.all(
      events.flatMap((eventId) =>
        Array.from({ length: 15 }, (_, i) =>
          purchaseTicket({ eventId, channel: "partner", buyerEmail: `x${i}@example.com`, cardNumber: "4000000000000001" }).then((r) => ({ eventId, r })),
        ),
      ),
    );
    for (const eventId of events) {
      expect(results.filter((x) => x.eventId === eventId && x.r.ok)).toHaveLength(CAPACITY);
      expect(await occupiedSeats(testPool(), eventId)).toBe(CAPACITY);
    }
  });
});
