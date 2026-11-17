-- Crea una base y un usuario por servicio (README del curso, sección 7).
-- Ejecutar UNA vez como superusuario:
--   sudo -u postgres psql -f init.sql
-- ⚠️ CAMBIA las contraseñas antes de usarlo en el servidor y compártelas solo con cada grupo.

CREATE USER auth_user     WITH PASSWORD 'auth_pass_cambiar';
CREATE USER events_user   WITH PASSWORD 'events_pass_cambiar';
CREATE USER orders_user   WITH PASSWORD 'orders_pass_cambiar';
CREATE USER payments_user WITH PASSWORD 'payments_pass_cambiar';
CREATE USER tickets_user  WITH PASSWORD 'tickets_pass_cambiar';
CREATE USER checkin_user  WITH PASSWORD 'checkin_pass_cambiar';

CREATE DATABASE auth_db     OWNER auth_user;
CREATE DATABASE events_db   OWNER events_user;
CREATE DATABASE orders_db   OWNER orders_user;
CREATE DATABASE payments_db OWNER payments_user;
CREATE DATABASE tickets_db  OWNER tickets_user;
CREATE DATABASE checkin_db  OWNER checkin_user;

-- Ningún servicio puede conectarse a la base de otro.
REVOKE ALL ON DATABASE auth_db     FROM PUBLIC;
REVOKE ALL ON DATABASE events_db   FROM PUBLIC;
REVOKE ALL ON DATABASE orders_db   FROM PUBLIC;
REVOKE ALL ON DATABASE payments_db FROM PUBLIC;
REVOKE ALL ON DATABASE tickets_db  FROM PUBLIC;
REVOKE ALL ON DATABASE checkin_db  FROM PUBLIC;
