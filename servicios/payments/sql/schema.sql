-- Modelo sugerido para payments_db. Ejecutar con el usuario payments_user:
--   psql -h localhost -U payments_user -d payments_db -f sql/schema.sql

CREATE TABLE IF NOT EXISTS payments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    UUID NOT NULL UNIQUE,            -- UNIQUE = nunca se cobra dos veces la misma orden
  amount      NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  currency    CHAR(3) NOT NULL DEFAULT 'BOB',
  card_last4  CHAR(4) NOT NULL,                -- SOLO los últimos 4 dígitos
  status      TEXT NOT NULL CHECK (status IN ('approved', 'rejected')),
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
