import { describe, expect, it } from "vitest";
import { checkPartnerKey, isValidPartnerKey } from "@/lib/partner/auth";
import { json, partnerError, requirePartnerKey } from "@/lib/partner/http";

const reqWith = (key?: string) =>
  new Request("http://test/api/partner/events", key === undefined ? {} : { headers: { "X-Api-Key": key } });

describe("chave de parceiro (unitário)", () => {
  it("AC-F4-01 ausente, vazia ou errada é inválida; a certa é válida", () => {
    expect(isValidPartnerKey(null, "segredo")).toBe(false);
    expect(isValidPartnerKey(undefined, "segredo")).toBe(false);
    expect(isValidPartnerKey("", "segredo")).toBe(false);
    expect(isValidPartnerKey("errada", "segredo")).toBe(false);
    expect(isValidPartnerKey("segredo ", "segredo")).toBe(false);
    expect(isValidPartnerKey("segredo", "segredo")).toBe(true);
  });

  it("AC-F4-01 sem PARTNER_API_KEY no ambiente, toda chave é inválida (fail closed)", () => {
    expect(isValidPartnerKey("qualquer", undefined)).toBe(false);
    expect(isValidPartnerKey("", "")).toBe(false);
  });

  it("AC-F4-01 lê o cabeçalho X-Api-Key sem diferenciar maiúsculas no nome", () => {
    const key = process.env.PARTNER_API_KEY!;
    expect(checkPartnerKey(reqWith(key))).toBe(true);
    expect(checkPartnerKey(new Request("http://test/", { headers: { "x-api-key": key } }))).toBe(true);
    expect(checkPartnerKey(reqWith())).toBe(false);
    expect(checkPartnerKey(reqWith("errada"))).toBe(false);
  });

  it("AC-F4-01 requirePartnerKey responde 401 {error:unauthorized} em JSON sem cache", async () => {
    const res = requirePartnerKey(reqWith("errada"))!;
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(requirePartnerKey(reqWith(process.env.PARTNER_API_KEY!))).toBeNull();
  });

  it("json e partnerError produzem o corpo exato", async () => {
    expect(await json(200, [1]).json()).toEqual([1]);
    const e = partnerError(409, "sold_out");
    expect(e.status).toBe(409);
    expect(await e.json()).toEqual({ error: "sold_out" });
  });
});
