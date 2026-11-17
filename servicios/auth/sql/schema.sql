-- Modelo sugerido para auth_db. Ejecutar con el usuario auth_user:
--   psql -h localhost -U auth_user -d auth_db -f sql/schema.sql

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,          -- se guarda en minúsculas
  password_hash TEXT NOT NULL,                 -- bcrypt, NUNCA la contraseña
  role          TEXT NOT NULL DEFAULT 'cliente'
                CHECK (role IN ('cliente', 'organizador', 'portero')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
