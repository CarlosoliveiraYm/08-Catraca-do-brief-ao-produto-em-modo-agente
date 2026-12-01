import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getPool } from "@/lib/db";
import { getEventOnSale, listEventsOnSale } from "@/lib/events/catalog";
import { closeTestPool, resetData } from "../helpers/db";
import { insertEvent, insertTicket } from "../helpers/fixtures";

describe("AC-F2-09 (R02) catálogo de eventos à venda", () => {
  beforeEach(resetData);
  afterAll(async () => {
    await closeTestPool();
    await getPool().end();
  });

  it("AC-F2-09 listEventsOnSale exclui draft e cancelled e traz availableSeats correto", async () => {
    const draft = await insertEvent({ status: "draft" });
    const cancelled = await insertEvent({ status: "cancelled" });
    const pub = await insertEvent({ status: "published", capacity: 5 });
    await insertTicket(pub, "pending");
    await insertTicket(pub, "confirmed");
    await insertTicket(pub, "declined");

    const list = await listEventsOnSale();
    expect(list.map((e) => e.id)).toEqual([pub]);
    expect(list[0]).toMatchObject({ availableSeats: 3, occupied: 2, capacity: 5 });

    expect(await getEventOnSale(pub)).toMatchObject({ id: pub, availableSeats: 3 });
    expect(await getEventOnSale(draft)).toBeNull();
    expect(await getEventOnSale(cancelled)).toBeNull();
    expect(await getEventOnSale("evt_naoexiste")).toBeNull();
  });
});
