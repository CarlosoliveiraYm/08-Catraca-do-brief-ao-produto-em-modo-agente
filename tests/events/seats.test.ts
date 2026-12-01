import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getPool } from "@/lib/db";
import { availableSeats, occupiedSeats } from "@/lib/events/seats";
import { closeTestPool, resetData, testPool } from "../helpers/db";
import { insertEvent, insertTicket } from "../helpers/fixtures";

describe("AC-F2-08 (R05) vagas ocupadas e disponíveis", () => {
  beforeEach(resetData);
  afterAll(async () => {
    await closeTestPool();
    await getPool().end();
  });

  it("AC-F2-08 availableSeats: lotação − ocupadas; 0 em cancelado; nunca negativo", () => {
    expect(availableSeats({ capacity: 5, status: "published" }, 2)).toBe(3);
    expect(availableSeats({ capacity: 5, status: "draft" }, 0)).toBe(5);
    expect(availableSeats({ capacity: 5, status: "published" }, 5)).toBe(0);
    expect(availableSeats({ capacity: 5, status: "cancelled" }, 0)).toBe(0);
    expect(availableSeats({ capacity: 2, status: "published" }, 3)).toBe(0);
  });

  it("AC-F2-08 occupiedSeats conta só pending + confirmed (declined, cancelled e refunded não ocupam)", async () => {
    const id = await insertEvent({ capacity: 10, status: "published" });
    for (const s of ["pending", "pending", "confirmed", "declined", "cancelled", "refunded"] as const) {
      await insertTicket(id, s);
    }
    await insertTicket(id, "confirmed", { checkedIn: true });
    expect(await occupiedSeats(testPool(), id)).toBe(4);
    const other = await insertEvent({ capacity: 10 });
    expect(await occupiedSeats(testPool(), other)).toBe(0);
  });
});
