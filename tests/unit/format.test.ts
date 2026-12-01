import { describe, expect, it } from "vitest";
import { centsToInput, formatBRL, formatDateTime, toIsoWithOffset, toLocalInputValue } from "@/lib/format";

describe("formatação", () => {
  it("formatBRL usa espaço comum e separadores brasileiros", () => {
    expect(formatBRL(35000)).toBe("R$ 350,00");
    expect(formatBRL(0)).toBe("R$ 0,00");
    expect(formatBRL(123456789)).toBe("R$ 1.234.567,89");
    expect(formatBRL(5)).toBe("R$ 0,05");
  });
  it("datas no fuso -03:00", () => {
    const d = new Date("2026-12-05T21:00:00-03:00");
    expect(toLocalInputValue(d)).toBe("2026-12-05T21:00");
    expect(toIsoWithOffset(d)).toBe("2026-12-05T21:00:00-03:00");
    expect(formatDateTime(d)).toBe("05/12/2026, 21:00");
  });
  it("centsToInput", () => {
    expect(centsToInput(15000)).toBe("150,00");
    expect(centsToInput(1005)).toBe("10,05");
  });
});
