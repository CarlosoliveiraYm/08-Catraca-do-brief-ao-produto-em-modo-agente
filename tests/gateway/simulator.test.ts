import { afterEach, describe, expect, it } from "vitest";
import { assertGatewayMode, simulateGateway } from "@/lib/gateway/simulator";

describe("gateway simulado (AC-F3-03)", () => {
  const card = (suffix: string) => `400000000000${suffix}`;
  const lo = () => 0;
  const hi = () => 1;

  it.each([
    ["0001", true, 2000, 4000],
    ["0002", false, 2000, 4000],
    ["0003", true, 30000, 38000],
    ["0004", false, 30000, 38000],
    ["0009", false, 2000, 4000],
    ["1234", false, 2000, 4000],
  ])("final %s -> aprovado=%s, atraso entre %d e %d ms (escala 1)", (suffix, approved, min, max) => {
    expect(simulateGateway(card(suffix), lo, 1)).toEqual({ approved, delayMs: min });
    expect(simulateGateway(card(suffix), hi, 1)).toEqual({ approved, delayMs: max });
    const d = simulateGateway(card(suffix), Math.random, 1).delayMs;
    expect(d).toBeGreaterThanOrEqual(min);
    expect(d).toBeLessThanOrEqual(max);
  });

  it("os atrasos cabem nas faixas do brief (2–5 s e 30–40 s) com folga para o polling de 0,5 s", () => {
    expect(simulateGateway(card("0001"), hi, 1).delayMs + 500).toBeLessThanOrEqual(5000);
    expect(simulateGateway(card("0003"), hi, 1).delayMs + 500).toBeLessThanOrEqual(40000);
    expect(simulateGateway(card("0003"), lo, 1).delayMs).toBeGreaterThanOrEqual(30000);
  });

  it("a escala só encurta o atraso (usada nos gates)", () => {
    expect(simulateGateway(card("0003"), lo, 0.01)).toEqual({ approved: true, delayMs: 300 });
  });

  describe("modo", () => {
    const original = process.env.PAYMENT_GATEWAY;
    afterEach(() => {
      process.env.PAYMENT_GATEWAY = original;
    });
    it("AC-F3-11 só aceita o modo simulado", () => {
      process.env.PAYMENT_GATEWAY = "simulated";
      expect(() => assertGatewayMode()).not.toThrow();
      process.env.PAYMENT_GATEWAY = "stripe";
      expect(() => assertGatewayMode()).toThrow(/só tem o gateway simulado/);
    });
  });
});
