-- 001_init: modelo de dados completo do MVP (F1.schema no PRD).
-- Regras rastreadas: R01 (checks de lotação/preço), R02/R11 (status do evento),
-- R03/R12 (price_cents gravado no ingresso), R09 (code único), R10 (checked_in_at).

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,          -- sempre gravado em minúsculas pela aplicação
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('organizer', 'participant')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,                -- hash SHA-256 do token do cookie
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions(user_id);

CREATE TABLE events (
  id            TEXT PRIMARY KEY,
  organizer_id  TEXT NOT NULL REFERENCES users(id),
  name          TEXT NOT NULL CHECK (length(trim(name)) > 0),
  starts_at     TIMESTAMPTZ NOT NULL,
  venue         TEXT NOT NULL CHECK (length(trim(venue)) > 0),
  capacity      INTEGER NOT NULL CHECK (capacity >= 1),
  price_cents   INTEGER NOT NULL CHECK (price_cents > 0),
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
  published_at  TIMESTAMPTZ,
  cancelled_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX events_organizer_id_idx ON events(organizer_id);
CREATE INDEX events_status_idx ON events(status);

CREATE TABLE tickets (
  id             TEXT PRIMARY KEY,
  event_id       TEXT NOT NULL REFERENCES events(id),
  code           TEXT NOT NULL UNIQUE,
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  price_cents    INTEGER NOT NULL CHECK (price_cents > 0),
  channel        TEXT NOT NULL CHECK (channel IN ('web', 'partner')),
  user_id        TEXT REFERENCES users(id),     -- nulo para compras da API (P5)
  buyer_email    TEXT NOT NULL,
  card_last4     TEXT NOT NULL,
  checked_in_at  TIMESTAMPTZ,
  resolved_at    TIMESTAMPTZ,                   -- quando saiu de pending
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tickets_event_status_idx ON tickets(event_id, status);
CREATE INDEX tickets_user_id_idx ON tickets(user_id);
