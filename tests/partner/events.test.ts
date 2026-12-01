import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/partner/events/route";
import { toIsoWithOffset } from "@/lib/format";
import { resetData } from "../helpers/db";
import { inDays, insertEvent, insertTicket } from "../helpers/fixtures";
import { teardownAll } from "../helpers/teardown";

const KEY = process.env.PARTNER_API_KEY!;
const list = (headers: Record<string, string> = { "X-Api-Key": KEY }) =>
  GET(new Request("http://test/api/partner/events", { headers }));

describe("GET /api/partner/events", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F4-01 sem chave, chave vazia ou errada -> 401 {error:unauthorized}", async () => {
    for (const headers of [{}, { "X-Api-Key": "" }, { "X-Api-Key": "errada" }] as Record<string, string>[]) {
      const res = await list(headers);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "unauthorized" });
    }
  });

  it("AC-F4-02 só eventos publicados, com o formato exato de 5 campos e availableSeats de R05", async () => {
    const startsAt = inDays(10);
    const pub = await insertEvent({ status: "published", name: "Show API", capacity: 3, priceCents: 12345, startsAt });
    await insertEvent({ status: "draft" });
    await insertEvent({ status: "cancelled" });
    await insertTicket(pub, "pending");
    await insertTicket(pub, "confirmed");
    await insertTicket(pub, "declined");

    const res = await list();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body).toEqual([
      { id: pub, name: "Show API", startsAt: toIsoWithOffset(startsAt), priceCents: 12345, availableSeats: 1 },
    ]);
    expect(body[0].startsAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/);
  });

  it("AC-F4-02 ordena por data de início e mostra 0 vagas quando lotado", async () => {
    const later = await insertEvent({ status: "published", startsAt: inDays(20), capacity: 1 });
    const sooner = await insertEvent({ status: "published", startsAt: inDays(5) });
    await insertTicket(later, "confirmed");
    const body = await (await list()).json();
    expect(body.map((e: { id: string }) => e.id)).toEqual([sooner, later]);
    expect(body[1].availableSeats).toBe(0);
  });
});
