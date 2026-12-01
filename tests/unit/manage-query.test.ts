import { describe, expect, it } from "vitest";
import { canonicalManageQuery, isManagePath } from "@/lib/http/manage-query";

const q = (s: string) => canonicalManageQuery(new URLSearchParams(s))?.toString() ?? null;
const UUID = "96eaaa4b-2993-4c10-9227-e469b5e46c09";

describe("AC-F5-08 URL canônica da página de gestão (nenhum texto livre da URL chega ao HTML)", () => {
  it("URLs já canônicas passam sem redirect", () => {
    expect(q("")).toBeNull();
    expect(q(`checkin=ok&attempt=${UUID}`)).toBeNull();
    expect(q("ok=created")).toBeNull();
    expect(q("error=capacity_below_occupied")).toBeNull();
    expect(q("ok=cancelled")).toBeNull();
    expect(q("error=confirm_required")).toBeNull();
  });

  it("texto livre, parâmetros desconhecidos, valores fora da lista e duplicados são descartados", () => {
    expect(q("checkin=Entrada%20liberada")).toBe("");
    expect(q("msg=Entrada%20liberada")).toBe("");
    expect(q(`checkin=ok&attempt=${UUID}&x=Ingresso%20j%C3%A1%20utilizado`)).toBe(`checkin=ok&attempt=${UUID}`);
    expect(q("checkin=ok&code=FORJADO1")).toBe("checkin=ok");
    expect(q("attempt=xyz")).toBe("");
    expect(q(`attempt=${UUID}&attempt=${UUID}`)).toBe("");
    expect(q("ok=Evento%20cancelado")).toBe("");
    expect(q("error=qualquer%20coisa")).toBe("");
  });

  it("só a página de gestão é afetada (não /new nem subrotas)", () => {
    expect(isManagePath("/organizer/events/evt_abc123")).toBe(true);
    expect(isManagePath("/organizer/events/new")).toBe(false);
    expect(isManagePath("/organizer/events")).toBe(false);
    expect(isManagePath("/organizer/events/evt_abc/checkin")).toBe(false);
  });
});
