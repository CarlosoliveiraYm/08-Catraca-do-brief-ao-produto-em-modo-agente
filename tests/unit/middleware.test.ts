import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

const UUID = "96eaaa4b-2993-4c10-9227-e469b5e46c09";
const run = (url: string, method = "GET") => middleware(new NextRequest(new URL(url, "http://localhost:3000"), { method }));
const passes = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("AC-F5-08 middleware da página de gestão", () => {
  it.each(["POST", "PUT", "PATCH", "DELETE"])("%s na página de gestão -> 405, sem renderizar (mesmo com texto na query)", (method) => {
    const res = run("/organizer/events/evt_abc?x=Entrada%20liberada", method);
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD");
  });

  it.each(["GET", "HEAD"])("%s com texto livre -> rewrite (200 no mesmo endereço) para a query limpa", (method) => {
    const res = run("/organizer/events/evt_abc?checkin=ok&x=Entrada%20liberada", method);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/organizer/events/evt_abc?checkin=ok");
  });

  it("GET canônico passa direto", () => {
    expect(passes(run(`/organizer/events/evt_abc?checkin=ok&attempt=${UUID}`))).toBe(true);
    expect(passes(run("/organizer/events/evt_abc"))).toBe(true);
  });

  it("outras rotas não são afetadas (inclusive POST em /api)", () => {
    expect(passes(run("/organizer/events/new?error=invalid_name&name=X"))).toBe(true);
    expect(passes(run("/api/organizer/events/evt_abc/checkin", "POST"))).toBe(true);
  });
});
