-- 002_checkin_attempts: cada tentativa de check-in fica registrada no servidor (AC-F5-08).
-- A página de gestão exibe o resultado a partir deste registro, nunca a partir da URL.
CREATE TABLE checkin_attempts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      TEXT NOT NULL REFERENCES events(id),
  organizer_id  TEXT NOT NULL REFERENCES users(id),
  code          TEXT NOT NULL,
  result        TEXT NOT NULL CHECK (result IN ('invalid', 'cancelled', 'not_confirmed', 'already_used', 'ok')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX checkin_attempts_event_idx ON checkin_attempts(event_id, created_at);
