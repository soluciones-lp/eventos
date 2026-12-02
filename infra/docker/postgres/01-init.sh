#!/bin/sh
# Crea una base y un usuario por servicio (equivale a infra/postgres/init.sql),
# con las contraseñas del archivo .env. Corre una sola vez, con el volumen vacío.
set -e
crear() {  # $1 = servicio, $2 = contraseña
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" <<SQL
CREATE USER $1_user WITH PASSWORD '$2';
CREATE DATABASE $1_db OWNER $1_user;
REVOKE ALL ON DATABASE $1_db FROM PUBLIC;
SQL
}
crear auth     "$AUTH_DB_PASSWORD"
crear events   "$EVENTS_DB_PASSWORD"
crear orders   "$ORDERS_DB_PASSWORD"
crear payments "$PAYMENTS_DB_PASSWORD"
crear tickets  "$TICKETS_DB_PASSWORD"
crear checkin  "$CHECKIN_DB_PASSWORD"
