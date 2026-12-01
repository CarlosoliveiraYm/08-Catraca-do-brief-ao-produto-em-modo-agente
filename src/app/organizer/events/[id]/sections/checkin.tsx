import { findCheckinAttempt } from "@/lib/checkin/attempts";
import { CHECKIN_MESSAGES } from "@/lib/checkin/messages";
import type { EventRow } from "@/lib/events/types";

type Props = { event: EventRow; organizerId: string; attemptId?: string };

const timeFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

// F5 — check-in na porta (R10). O campo continua disponível em evento cancelado (spec 2.1).
// A mensagem vem da tentativa GRAVADA no servidor (AC-F5-08): parâmetros da URL como
// ?checkin=ok não são usados para exibir nada.
export async function CheckinSection({ event, organizerId, attemptId }: Props) {
  const attempt = await findCheckinAttempt(attemptId, event.id, organizerId);
  const ok = attempt?.result === "ok";
  return (
    <section id="checkin">
      <h2>Check-in</h2>
      {attempt && (
        <p role="status" id="checkin-result" style={{ color: ok ? "green" : "crimson", fontWeight: "bold" }}>
          {`${CHECKIN_MESSAGES[attempt.result]} (código ${attempt.code}, registrado às ${timeFmt.format(attempt.createdAt)})`}
        </p>
      )}
      <form method="post" action={`/api/organizer/events/${event.id}/checkin`}>
        <label>
          Código do ingresso{" "}
          <input name="code" required autoComplete="off" autoFocus={Boolean(attempt)} />
        </label>{" "}
        <button type="submit">Registrar entrada</button>
      </form>
    </section>
  );
}
