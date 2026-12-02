#!/bin/sh
# Crea las tablas de cada servicio. Corre una sola vez, cuando el volumen de PostgreSQL está vacío.
# "SET ROLE" hace que las tablas queden a nombre del usuario del servicio, no de postgres.
set -e
for s in auth events orders payments tickets checkin; do
  echo "Esquema de $s"
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "${s}_db" \
       -c "SET ROLE ${s}_user;" -f "/schemas/$s.sql"
done
