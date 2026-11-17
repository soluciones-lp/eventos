-- Modelo sugerido para checkin_db. Ejecutar con el usuario checkin_user:
--   psql -h localhost -U checkin_user -d checkin_db -f sql/schema.sql

CREATE TABLE IF NOT EXISTS check_ins (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id      UUID NOT NULL UNIQUE,           -- UNIQUE = una entrada solo puede ingresar UNA vez
  code           TEXT NOT NULL,
  event_id       UUID NOT NULL,
  gatekeeper_id  UUID NOT NULL,                  -- "sub" del JWT del portero
  checked_in_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_check_ins_event ON check_ins (event_id);
