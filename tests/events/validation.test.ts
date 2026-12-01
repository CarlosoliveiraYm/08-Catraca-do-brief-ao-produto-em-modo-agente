import { describe, expect, it } from "vitest";
import { eventErrorMessage, parseEventForm, parseLocalDateTime, parsePriceToCents } from "@/lib/events/validation";

const NOW = new Date("2026-12-01T12:00:00-03:00");
const valid = { name: "Jazz", startsAt: "2026-12-05T21:00", venue: "Porão", capacity: "2", price: "100,00" };

describe("parseEventForm (R01 / AC-F2-01, AC-F2-02)", () => {
  it("aceita dados válidos e converte preço e data", () => {
    expect(parseEventForm(valid, NOW)).toEqual({
      ok: true,
      data: {
        name: "Jazz",
        venue: "Porão",
        capacity: 2,
        priceCents: 10000,
        startsAt: new Date("2026-12-05T21:00:00-03:00"),
      },
    });
  });

  it.each([
    [{ name: "  " }, "invalid_name"],
    [{ venue: "" }, "invalid_venue"],
    [{ startsAt: "amanha" }, "invalid_starts_at"],
    [{ startsAt: "2026-02-31T10:00" }, "invalid_starts_at"],
    [{ startsAt: "2026-11-30T21:00" }, "past_starts_at"],
    [{ startsAt: "2026-12-01T12:00" }, "past_starts_at"],
    [{ capacity: "0" }, "invalid_capacity"],
    [{ capacity: "2.5" }, "invalid_capacity"],
    [{ capacity: "-1" }, "invalid_capacity"],
    [{ capacity: "" }, "invalid_capacity"],
    [{ price: "0" }, "invalid_price"],
    [{ price: "0,00" }, "invalid_price"],
    [{ price: "abc" }, "invalid_price"],
    [{ price: "-10" }, "invalid_price"],
  ])("%j -> %s", (patch, code) => {
    expect(parseEventForm({ ...valid, ...patch }, NOW)).toEqual({ ok: false, error: code });
  });
});

describe("preço e data", () => {
  it.each([
    ["100", 10000],
    ["100,5", 10050],
    ["100,50", 10050],
    ["100.50", 10050],
    ["150,00", 15000],
    [" 20 ", 2000],
  ])("preço %j -> %d centavos", (raw, cents) => {
    expect(parsePriceToCents(raw)).toBe(cents);
  });
  it("data local é interpretada em -03:00", () => {
    expect(parseLocalDateTime("2026-12-05T21:00")?.toISOString()).toBe("2026-12-06T00:00:00.000Z");
  });
});

describe("mensagens", () => {
  it("capacity_below_occupied inclui o número de ocupadas", () => {
    expect(eventErrorMessage("capacity_below_occupied", 2)).toBe(
      "A lotação não pode ser menor que as vagas ocupadas (2)",
    );
    expect(eventErrorMessage("past_starts_at")).toBe("A data de início precisa estar no futuro");
    expect(eventErrorMessage("nao_existe")).toBeNull();
  });
});
