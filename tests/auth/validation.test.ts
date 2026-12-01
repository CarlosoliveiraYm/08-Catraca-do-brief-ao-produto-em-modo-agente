import { describe, expect, it } from "vitest";
import { authErrorMessage, parseSignup } from "@/lib/auth/validation";

describe("parseSignup (AC-F1-05)", () => {
  const ok = { name: "Ana", email: "Ana@Example.com ", password: "segredo123" };

  it("aceita dados válidos e normaliza o e-mail", () => {
    expect(parseSignup(ok)).toEqual({
      ok: true,
      data: { name: "Ana", email: "ana@example.com", password: "segredo123" },
    });
  });
  it.each([
    [{ ...ok, name: "   " }, "invalid_name"],
    [{ ...ok, name: undefined }, "invalid_name"],
    [{ ...ok, email: "nao-e-email" }, "invalid_email"],
    [{ ...ok, password: "1234567" }, "weak_password"],
    [{ name: "", email: "x", password: "1" }, "invalid_name"],
  ])("%j -> %s", (input, code) => {
    expect(parseSignup(input)).toEqual({ ok: false, error: code });
  });
});

describe("mensagens exibidas", () => {
  it("mapeia códigos para os textos da spec", () => {
    expect(authErrorMessage("email_taken")).toBe("E-mail já cadastrado");
    expect(authErrorMessage("invalid_credentials")).toBe("E-mail ou senha inválidos");
    expect(authErrorMessage("qualquer")).toBeNull();
    expect(authErrorMessage(undefined)).toBeNull();
  });
});
