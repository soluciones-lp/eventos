# auth: EntradasYa v1

| | |
|---|---|
| **Grupo** | 2 |
| **Tecnología** | Node.js 20 + Express |
| **Puerto** | 3001 |
| **Base de datos** | `auth_db` (usuario `auth_user`) |
| **Contrato** | [contratos/auth.md](../../contratos/auth.md) y [acuerdos globales](../../contratos/00-acuerdos-globales.md) |

Gestiona los usuarios y emite el **JWT** que usan todos los demás servicios.

## Lo que ya está hecho en este esqueleto

- [x] La configuración se lee de variables de entorno (`src/config.js`). Si falta una, el servicio no arranca.
- [x] Logs con fecha, nivel, servicio y `X-Request-Id` (`src/logger.js`).
- [x] `GET /health`, que revisa la conexión a PostgreSQL.
- [x] Formato de error del contrato, middleware `requireAuth(...roles)` y `asyncHandler` (`src/http.js`).
- [x] Las 3 rutas del contrato implementadas y probadas contra PostgreSQL 18 (registro, inicio de sesión, `/auth/me`, correo repetido, datos inválidos, token falso).
- [x] Tabla sugerida en `sql/schema.sql`.

## Lo que te falta

- [x] `POST /auth/register`: validar los datos, cifrar con `bcryptjs` y responder `{ user, token }`.
- [x] `POST /auth/login`: comparar con bcrypt y responder `{ user, token }`.
- [x] `GET /auth/me`.
- [x] Una función `signToken(user)` que genere el JWT con **exactamente** este payload: `{ sub, name, email, role }` y `expiresIn: 24h`.
- [x] Probar el flujo completo con los ejemplos de abajo.
- [ ] El pipeline de despliegue al servidor Ubuntu (criterio de aceptación 4).
- [ ] La bitácora de problemas.

## ⚠️ Advertencias del contrato

1. **Los otros 7 servicios dependen del payload del JWT.** Usa `sub` (no `id` ni `userId`), `role` con los valores exactos `cliente`, `organizador` o `portero`, y además `email` y `name`. Si cambias cualquiera de estos nombres, se rompe todo el sistema.
2. **`JWT_SECRET` es compartido:** el mismo valor en todos los servicios y de al menos 32 caracteres. Acuérdenlo entre todos los grupos y compártanlo por un canal privado, **nunca en el repositorio**.
3. Firma con **HS256**: es el algoritmo por defecto de `jsonwebtoken`, no lo cambies.
4. **Nunca** devuelvas `password_hash` en una respuesta ni lo escribas en el log.
5. El login responde **el mismo error** si el correo no existe o si la contraseña es incorrecta: `401 INVALID_CREDENTIALS`.
6. Guarda el correo en minúsculas, para que `Ana@Correo.com` y `ana@correo.com` sean el mismo usuario.

## Variables de entorno

| Variable | Ejemplo | Descripción |
|---|---|---|
| `PORT` | `3001` | Puerto HTTP |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` o `error` |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | Servidor PostgreSQL |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | `auth_db` / `auth_user` / … | Base propia |
| `JWT_SECRET` | 32 caracteres o más | Secreto compartido |
| `JWT_EXPIRES_IN` | `24h` | Duración del token |

## Cómo ejecutarlo

**Requisitos:** Node.js 20 o superior, y PostgreSQL con `auth_db` creada. Para crearla, ejecuta [infra/postgres/init.sql](../../infra/postgres/init.sql).

```bash
cp .env.example .env          # y edita los valores
npm install
psql -h localhost -U auth_user -d auth_db -f sql/schema.sql
npm run dev                   # o: npm start
```

## Cómo probarlo

```bash
curl http://localhost:3001/health

curl -X POST http://localhost:3001/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Ana Pérez","email":"ana@correo.com","password":"secreta123"}'

curl -X POST http://localhost:3001/auth/login -H "Content-Type: application/json" \
  -d '{"email":"ana@correo.com","password":"secreta123"}'

curl http://localhost:3001/auth/me -H "Authorization: Bearer <token>"
```

Para revisar el contenido de tu token, pégalo en https://jwt.io y confirma que tiene `sub`, `name`, `email` y `role`.
