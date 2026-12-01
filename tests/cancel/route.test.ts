import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

let sessionToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "catraca_session" && sessionToken ? { name, value: sessionToken } : undefined),
  }),
}));

import { POST } from "@/app/api/organizer/events/[id]/cancel/route";
import { createSession } from "@/lib/auth/service";
import { resetData, testPool } from "../helpers/db";
import { insertEvent, ORG_A, ORG_B, PARTICIPANT } from "../helpers/fixtures";
import { teardownAll } from "../helpers/teardown";

async function post(asUser: string | null, eventId: string, fields: Record<string, string> = { confirm: "yes" }) {
  sessionToken = asUser ? (await createSession(asUser)).token : undefined;
  const req = new Request(`http://localhost/api/organizer/events/${eventId}/cancel`, {
    method: "POST",
    body: new URLSearchParams(fields),
  });
  return POST(req, { params: Promise.resolve({ id: eventId }) });
}
const status = async (id: string) => (await testPool().query("SELECT status FROM events WHERE id = $1", [id])).rows[0].status;

describe("F6 POST /api/organizer/events/{id}/cancel", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F6-04 outro organizador e participante -> 404; visitante -> login; nada muda", async () => {
    const e = await insertEvent({ status: "published", organizerId: ORG_A });
    expect((await post(ORG_B, e)).status).toBe(404);
    expect((await post(PARTICIPANT, e)).status).toBe(404);
    const visitor = await post(null, e);
    expect(visitor.status).toBe(303);
    expect(visitor.headers.get("location")).toMatch(/^\/login/);
    expect(await status(e)).toBe("published");
  });

  it("AC-F6-01 POST sem corpo -> confirm_required (não 500)", async () => {
    const e = await insertEvent({ status: "published", organizerId: ORG_A });
    sessionToken = (await createSession(ORG_A)).token;
    const res = await POST(new Request(`http://localhost/api/organizer/events/${e}/cancel`, { method: "POST" }), {
      params: Promise.resolve({ id: e }),
    });
    expect(res.headers.get("location")).toBe(`/organizer/events/${e}?error=confirm_required`);
    expect(await status(e)).toBe("published");
  });

  it("AC-F6-01 dono com confirmação -> 303 ok=cancelled; sem confirmação -> confirm_required e nada muda", async () => {
    const e = await insertEvent({ status: "published", organizerId: ORG_A });
    const noConfirm = await post(ORG_A, e, {});
    expect(noConfirm.headers.get("location")).toBe(`/organizer/events/${e}?error=confirm_required`);
    expect(await status(e)).toBe("published");
    const ok = await post(ORG_A, e);
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe(`/organizer/events/${e}?ok=cancelled`);
    expect(await status(e)).toBe("cancelled");
  });
});
