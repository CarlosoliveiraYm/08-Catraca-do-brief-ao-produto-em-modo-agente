import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// O handler lê o cookie de sessão via next/headers; aqui o cookie vem de uma variável do teste.
let sessionToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "catraca_session" && sessionToken ? { name, value: sessionToken } : undefined),
  }),
}));

import { POST } from "@/app/api/organizer/events/[id]/checkin/route";
import { createSession } from "@/lib/auth/service";
import { resetData, testPool } from "../helpers/db";
import { insertEvent, insertTicket, ORG_A, ORG_B, PARTICIPANT } from "../helpers/fixtures";
import { teardownAll } from "../helpers/teardown";

async function confirmedTicket(eventId: string) {
  const id = await insertTicket(eventId, "confirmed");
  const { rows } = await testPool().query<{ code: string }>("SELECT code FROM tickets WHERE id = $1", [id]);
  return { id, code: rows[0].code };
}

const checkedInAt = async (id: string) =>
  (await testPool().query<{ c: Date | null }>("SELECT checked_in_at AS c FROM tickets WHERE id = $1", [id])).rows[0].c;

async function post(asUser: string | null, eventId: string, code: string) {
  sessionToken = asUser ? (await createSession(asUser)).token : undefined;
  const req = new Request(`http://localhost/api/organizer/events/${eventId}/checkin`, {
    method: "POST",
    body: new URLSearchParams({ code }),
  });
  return POST(req, { params: Promise.resolve({ id: eventId }) });
}

describe("F5 POST /api/organizer/events/{id}/checkin", () => {
  beforeEach(resetData);
  afterAll(teardownAll);

  it("AC-F5-07 outro organizador recebe 404 sem dado e o ingresso não é marcado", async () => {
    const e = await insertEvent({ status: "published", organizerId: ORG_A });
    const t = await confirmedTicket(e);
    const res = await post(ORG_B, e, t.code);
    expect(res.status).toBe(404);
    const body = await res.text();
    expect(body).not.toContain(t.code);
    expect(body).not.toContain(e);
    expect(await checkedInAt(t.id)).toBeNull();
  });

  it("AC-F5-07 participante recebe 404 e visitante vai para /login, sem marcar", async () => {
    const e = await insertEvent({ status: "published", organizerId: ORG_A });
    const t = await confirmedTicket(e);
    expect((await post(PARTICIPANT, e, t.code)).status).toBe(404);
    const anon = await post(null, e, t.code);
    expect(anon.status).toBe(303);
    expect(anon.headers.get("location")).toMatch(/^\/login/);
    expect(await checkedInAt(t.id)).toBeNull();
  });

  it("AC-F5-07 evento inexistente -> 404", async () => {
    expect((await post(ORG_A, "evt_naoexiste", "ABCDEFGH")).status).toBe(404);
  });

  it("AC-F5-05 o dono faz o check-in: 303 para a página com checkin=ok e o código normalizado", async () => {
    const e = await insertEvent({ status: "published", organizerId: ORG_A });
    const t = await confirmedTicket(e);
    const res = await post(ORG_A, e, `  ${t.code.toLowerCase()} `);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`/organizer/events/${e}?checkin=ok&code=${t.code}`);
    expect(await checkedInAt(t.id)).not.toBeNull();
    const again = await post(ORG_A, e, t.code);
    expect(again.headers.get("location")).toBe(`/organizer/events/${e}?checkin=already_used&code=${t.code}`);
  });
});
