import { CHECKIN_MESSAGES, isCheckinResult, normalizeCode } from "@/lib/checkin/messages";
import type { EventRow } from "@/lib/events/types";

type Props = { event: EventRow; result?: string; code?: string };

// F5 — check-in na porta (R10). O campo continua disponível em evento cancelado (spec 2.1).
export function CheckinSection({ event, result, code }: Props) {
  const outcome = isCheckinResult(result) ? result : null;
  const consulted = normalizeCode(code);
  const ok = outcome === "ok";
  return (
    <section id="checkin">
      <h2>Check-in</h2>
      {outcome && (
        <p role="status" id="checkin-result" style={{ color: ok ? "green" : "crimson", fontWeight: "bold" }}>
          {consulted ? `${CHECKIN_MESSAGES[outcome]} (código ${consulted})` : CHECKIN_MESSAGES[outcome]}
        </p>
      )}
      <form method="post" action={`/api/organizer/events/${event.id}/checkin`}>
        <label>
          Código do ingresso{" "}
          <input name="code" required autoComplete="off" autoFocus={Boolean(outcome)} />
        </label>{" "}
        <button type="submit">Registrar entrada</button>
      </form>
    </section>
  );
}
