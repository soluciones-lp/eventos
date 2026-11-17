# checkin: EntradasYa v1

| | |
|---|---|
| **Grupo** | 8 |
| **Tecnología** | Go 1.22+ (`net/http`, pgx y golang-jwt) |
| **Puerto** | 3007 |
| **Base de datos** | `checkin_db` (usuario `checkin_user`) |
| **Llama a** | `tickets` |
| **Contrato** | [contratos/checkin.md](../../contratos/checkin.md), [contratos/tickets.md](../../contratos/tickets.md) y [acuerdos globales](../../contratos/00-acuerdos-globales.md) |

Controla el ingreso a los eventos. Cada entrada se puede usar **una sola vez**.

## Lo que ya está hecho en este esqueleto

- [x] La configuración se lee de variables de entorno, incluidos `TICKETS_URL` y su timeout.
- [x] Logs con `slog`, `X-Request-Id`, formato de error y captura de panics (`httpx.go`).
- [x] **Validación del JWT** con `requireRole(secret, roles, handler)` (`auth.go`). Dentro del handler, `user.Subject` es el id del portero.
- [x] `GET /health`, que revisa la conexión a PostgreSQL.
- [x] Cliente HTTP con timeout para llamar a `tickets`.
- [x] Structs de la petición y de la respuesta de `tickets`.
- [x] Las rutas del contrato declaradas, respondiendo `501`.
- [x] Tabla sugerida, con `UNIQUE (ticket_id)`.

## Lo que te falta

- [x] `POST /checkin/scan`: llamar a `tickets`, aplicar las reglas y registrar el ingreso.
- [x] `GET /checkin/events/{eventId}/stats`.
- [x] Probar el criterio de aceptación 2: **un segundo escaneo del mismo código se rechaza** con `ALREADY_USED`.
- [x] Probado contra PostgreSQL 18 y tickets real: 20 pruebas, incluidos 10 escaneos simultáneos de la misma entrada (pasa 1) y tickets caído o con token interno incorrecto (503, no pasa nadie). Se usa `INSERT ... ON CONFLICT DO NOTHING` sobre `UNIQUE (ticket_id)`, equivalente al manejo del error 23505.
- [ ] El pipeline de despliegue y la bitácora.

## ⚠️ Advertencias del contrato

1. **Un ingreso rechazado responde `200`** con `"result": "rejected"` y un `reason`. No uses 4xx para "no pasa": la web muestra el motivo.
2. **Nunca dos ingresos con la misma entrada,** aunque dos porteros escaneen al mismo tiempo. Intenta el `INSERT` directamente y, si la base responde con clave duplicada (código Postgres `23505`), es `ALREADY_USED`. No hagas "primero consulto, después inserto".
3. **Si `tickets` no responde, responde `503`.** Nunca dejes pasar a alguien sin validar su entrada.
4. Para llamar a `GET /tickets/validate`, envía `X-Internal-Token` y reenvía el `X-Request-Id`, que obtienes con `requestID(r.Context())`.
5. Los valores de `reason` son exactamente `INVALID_CODE`, `WRONG_EVENT`, `TICKET_CANCELLED` o `ALREADY_USED`. Con `ALREADY_USED`, incluye `firstCheckInAt`.
6. El portero envía el `eventId` del evento en el que trabaja. Compáralo con el `eventId` que devuelve `tickets`.

## Variables de entorno

| Variable | Ejemplo | Descripción |
|---|---|---|
| `PORT` | `3007` | Puerto HTTP |
| `LOG_LEVEL` | `info` | Nivel de log |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | PostgreSQL |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | `checkin_db` / `checkin_user` / … | Base propia |
| `TICKETS_URL` | `http://localhost:3005` | Dirección de `tickets` |
| `TICKETS_TIMEOUT_MS` | `3000` | Timeout de la llamada a `tickets` |
| `JWT_SECRET` | 32 caracteres o más | Secreto compartido |
| `INTERNAL_API_KEY` | … | Token interno compartido |

## Cómo ejecutarlo

```bash
cp .env.example .env
go mod tidy                     # solo la primera vez
psql -h localhost -U checkin_user -d checkin_db -f sql/schema.sql
go run .
```

## Cómo probarlo

```bash
curl http://localhost:3007/health

# Necesitas un token de portero emitido por auth
curl -X POST http://localhost:3007/checkin/scan -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{"code":"EY-8F3K2QXA","eventId":"<eventId>"}'
# Repite el mismo comando: debe responder "result":"rejected","reason":"ALREADY_USED"
```

Mientras `tickets` no esté listo, puedes simularlo con un pequeño servidor que responda a `/tickets/validate`.
