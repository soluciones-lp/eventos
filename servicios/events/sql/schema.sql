-- Modelo sugerido para events_db. Ejecutar con el usuario events_user:
--   psql -h localhost -U events_user -d events_db -f sql/schema.sql

CREATE TABLE IF NOT EXISTS events (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id UUID NOT NULL,                       -- el "sub" del JWT del organizador
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  date         TIMESTAMPTZ NOT NULL,
  venue        TEXT NOT NULL,
  image_url    TEXT,
  status       TEXT NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'published', 'cancelled')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sectors (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id  UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  price     NUMERIC(10,2) NOT NULL CHECK (price > 0),
  capacity  INT NOT NULL CHECK (capacity > 0),
  available INT NOT NULL CHECK (available >= 0 AND available <= capacity)
);

-- Una fila por orden: permite que reserve/release sean idempotentes.
CREATE TABLE IF NOT EXISTS reservations (
  order_id    UUID PRIMARY KEY,
  sector_id   UUID NOT NULL REFERENCES sectors(id),
  quantity    INT NOT NULL CHECK (quantity BETWEEN 1 AND 6),
  released    BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_events_status_date ON events (status, date);
CREATE INDEX IF NOT EXISTS idx_events_organizer   ON events (organizer_id);
CREATE INDEX IF NOT EXISTS idx_sectors_event      ON sectors (event_id);
