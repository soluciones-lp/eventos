-- Modelo sugerido para orders_db. Ejecutar con el usuario orders_user:
--   psql -h localhost -U orders_user -d orders_db -f sql/schema.sql

CREATE TABLE IF NOT EXISTS orders (
  id              UUID PRIMARY KEY,                -- se genera ANTES de llamar a otros servicios
  user_id         UUID NOT NULL,
  user_email      TEXT NOT NULL,
  user_name       TEXT NOT NULL,
  idempotency_key TEXT,
  status          TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'rejected', 'cancelled')),
  event_id        UUID NOT NULL,
  event_name      TEXT,
  event_date      TIMESTAMPTZ,
  venue           TEXT,
  sector_id       UUID NOT NULL,
  sector_name     TEXT,
  quantity        INT NOT NULL CHECK (quantity BETWEEN 1 AND 6),
  unit_price      NUMERIC(10,2),
  total           NUMERIC(10,2),
  currency        CHAR(3) NOT NULL DEFAULT 'BOB',
  card_last4      CHAR(4),                         -- NUNCA el número completo
  email_sent      BOOLEAN NOT NULL DEFAULT false,
  error_code      TEXT,                            -- por qué se rechazó (SOLD_OUT, PAYMENT_REJECTED...)
  error_details   JSONB,                           -- para repetir la misma respuesta ante un doble clic
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Doble clic = misma clave = misma orden. Al rechazarse una orden, su clave se borra (NULL)
  -- para que el cliente pueda volver a intentar la compra con la misma clave.
  UNIQUE (user_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS order_tickets (
  ticket_id    UUID PRIMARY KEY,
  order_id     UUID NOT NULL REFERENCES orders(id),
  code         TEXT NOT NULL,
  download_url TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_user  ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_event ON orders (event_id) WHERE status = 'paid';
