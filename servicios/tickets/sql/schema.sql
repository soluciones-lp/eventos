-- Modelo sugerido para tickets_db. Ejecutar con el usuario tickets_user:
--   psql -h localhost -U tickets_user -d tickets_db -f sql/schema.sql

CREATE TABLE IF NOT EXISTS tickets (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL UNIQUE,              -- 'EY-XXXXXXXX'
  order_id    UUID NOT NULL,
  user_id     UUID NOT NULL,
  event_id    UUID NOT NULL,
  event_name  TEXT NOT NULL,
  event_date  TIMESTAMPTZ NOT NULL,
  venue       TEXT NOT NULL,
  sector_name TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'cancelled')),
  pdf_path    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tickets_order ON tickets (order_id);
CREATE INDEX IF NOT EXISTS idx_tickets_user  ON tickets (user_id);
