import { describe, expect, it } from "vitest";
import { readForm } from "@/lib/http/form";

describe("readForm", () => {
  it("lê formulário urlencoded normalmente", async () => {
    const req = new Request("http://x/", { method: "POST", body: new URLSearchParams({ a: "1" }) });
    expect((await readForm(req)).get("a")).toBe("1");
  });
  it("corpo ausente ou JSON vira formulário vazio (em vez de exceção -> HTTP 500)", async () => {
    expect([...(await readForm(new Request("http://x/", { method: "POST" }))).keys()]).toEqual([]);
    const json = new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    expect([...(await readForm(json)).keys()]).toEqual([]);
  });
});
