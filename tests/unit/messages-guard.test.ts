import { describe, expect, it } from "vitest";
import { AUTH_ERRORS } from "@/lib/auth/validation";
import { CHECKIN_MESSAGES } from "@/lib/checkin/messages";
import { EVENT_ERRORS, EVENT_OK } from "@/lib/events/validation";
import { TICKET_STATUS_LABEL } from "@/lib/tickets/types";

// AC-F5-08: a página de gestão só pode conter uma mensagem da R10 quando ela vem de um check-in real.
// Para isso, nenhuma outra mensagem da UI pode CONTER uma das cinco (ex.: "Evento cancelado não pode…").
const R10 = Object.values(CHECKIN_MESSAGES);
const OTHER_UI_TEXTS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(EVENT_ERRORS).map(([k, v]) => [`EVENT_ERRORS.${k}`, v])),
  ...Object.fromEntries(Object.entries(EVENT_OK).map(([k, v]) => [`EVENT_OK.${k}`, v])),
  ...Object.fromEntries(Object.entries(AUTH_ERRORS).map(([k, v]) => [`AUTH_ERRORS.${k}`, v])),
  ...Object.fromEntries(Object.entries(TICKET_STATUS_LABEL).map(([k, v]) => [`TICKET_STATUS_LABEL.${k}`, v])),
  cancelamentoSecao: "Este evento foi cancelado. O cancelamento é irreversível.",
  compraEsgotada: "Ingressos esgotados",
};

describe("AC-F5-08 guarda: mensagens da UI não contêm as mensagens de check-in da R10", () => {
  it.each(Object.entries(OTHER_UI_TEXTS))("%s não contém nenhuma mensagem da R10", (_key, text) => {
    for (const m of R10) expect(text.toLowerCase()).not.toContain(m.toLowerCase());
  });
});
