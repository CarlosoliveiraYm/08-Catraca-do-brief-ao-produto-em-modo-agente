import { describe, expect, it } from "vitest";
import { accessDecision, homeFor, loginFailureUrl, loginUrl, safeNext } from "@/lib/auth/access";

describe("accessDecision (R13 / AC-F1-07)", () => {
  it.each([
    [null, "organizer", "login"],
    [null, "participant", "login"],
    [{ role: "participant" }, "organizer", "not_found"],
    [{ role: "organizer" }, "participant", "not_found"],
    [{ role: "organizer" }, "organizer", "ok"],
    [{ role: "participant" }, "participant", "ok"],
  ] as const)("usuário %j exigindo %s -> %s", (user, role, expected) => {
    expect(accessDecision(user, role)).toBe(expected);
  });
});

describe("safeNext (open redirect)", () => {
  it.each([
    ["/organizer/events", "/organizer/events"],
    ["/events/evt_1?x=1", "/events/evt_1?x=1"],
    ["//evil.example", null],
    ["/\\evil.example", null],
    ["https://evil.example", null],
    ["", null],
    [undefined, null],
    [42, null],
  ])("%j -> %j", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });
});

describe("destinos padrão", () => {
  it("organizador vai para a área dele; participante para a vitrine", () => {
    expect(homeFor("organizer")).toBe("/organizer/events");
    expect(homeFor("participant")).toBe("/");
  });
  it("loginUrl codifica o next", () => {
    expect(loginUrl("/organizer/events/evt_1")).toBe("/login?next=%2Forganizer%2Fevents%2Fevt_1");
  });
});

describe("loginFailureUrl (C-07)", () => {
  it("sem next: exatamente /login?error=invalid_credentials (não ecoa o e-mail)", () => {
    expect(loginFailureUrl(null)).toBe("/login?error=invalid_credentials");
  });
  it("com next seguro: preserva o next", () => {
    expect(loginFailureUrl("/organizer/events")).toBe("/login?error=invalid_credentials&next=%2Forganizer%2Fevents");
  });
});
