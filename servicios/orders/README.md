# orders: EntradasYa v1

| | |
|---|---|
| **Grupo** | 4 |
| **Tecnología** | Node.js 20 + Express. El README del curso sugiere .NET 8; **confirmar el cambio con el docente** |
| **Puerto** | 3003 |
| **Base de datos** | `orders_db` (usuario `orders_user`) |
| **Llama a** | `events`, `payments`, `tickets` y `notifications` |
| **Contrato** | [contratos/orders.md](../../contratos/orders.md), [acuerdos globales](../../contratos/00-acuerdos-globales.md), y los contratos de [events](../../contratos/events.md), [payments](../../contratos/payments.md), [tickets](../../contratos/tickets.md) y [notifications](../../contratos/notifications.md) |

Gestiona las compras y **coordina** a los demás servicios durante el proceso. Es el servicio con más dependencias del sistema.

## Lo que ya está hecho en este esqueleto

- [x] La configuración se lee de variables de entorno, incluidas las URL y los timeouts de los 4 servicios.
- [x] Logs con fecha, nivel, servicio y `X-Request-Id`.
- [x] `GET /health`, que revisa la conexión a PostgreSQL.
- [x] Formato de error del contrato, `requireAuth(...roles)` y `asyncHandler` (`src/http.js`).
- [x] **Cliente HTTP listo** (`src/clients.js`): la función `call(servicio, método, ruta, cuerpo, { requestId })` ya aplica el timeout, `X-Internal-Token` y `X-Request-Id`. Si el servicio no responde, lanza `ServiceUnavailableError`.
- [x] Las rutas del contrato declaradas en el orden correcto, respondiendo `501`.
- [x] Tablas sugeridas en `sql/schema.sql`.

## Lo que te falta

- [x] `POST /orders`: el flujo completo (los pasos están detallados como TODO en `src/index.js`).
- [x] `GET /orders/me`, `GET /orders/:orderId` y `GET /orders/events/:eventId/sales`.
- [x] Una función que convierta las filas de la base al objeto `Order` del contrato.
- [x] `ServiceUnavailableError` se convierte en `503 SERVICE_UNAVAILABLE` dentro de cada ruta (y se liberan los cupos cuando corresponde).
- [x] Probar los 3 casos de error del criterio de aceptación 3: evento agotado, pago rechazado y compra con `notifications` apagado.
- [x] Probado de punta a punta con los 5 servicios reales: 32 pruebas, incluidos triple clic (1 orden), precio falso enviado por la web (se ignora) y cada servicio caído (events, payments, tickets, notifications).
- [x] Agregadas las columnas `error_code` y `error_details`: al rechazarse una orden se libera su `Idempotency-Key` para que el cliente pueda reintentar, y un doble clic recibe la misma respuesta.
- [ ] El pipeline de despliegue y la bitácora.

## ⚠️ Advertencias del contrato

1. **Genera el `orderId` antes de llamar a nadie** y envíalo en todas las llamadas. La idempotencia de `events`, `payments` y `tickets` depende de él.
2. **Si el pago se rechaza o falla, llama a `release` en `events`.** Si no, esos cupos quedan bloqueados para siempre.
3. **Un pago rechazado llega con `200`** y `status: "rejected"`: no es un error HTTP. Revisa `body.status`, no solo el código.
4. **Si `notifications` está apagado, la compra igual se completa** (`emailSent: false`). Es un criterio de aceptación.
5. **El precio se toma de la respuesta de `reserve`**, nunca de lo que envía la web.
6. **Nunca guardes ni escribas en el log el número de la tarjeta ni el CVV.** Solo `cardLast4`.
7. El correo y el nombre del cliente vienen en el JWT (`req.user.email` y `req.user.name`). **No llames a `auth`.**
8. Los montos se calculan con 2 decimales y se guardan como `NUMERIC(10,2)`. Ojo: `pg` devuelve `NUMERIC` como texto. Conviértelo con `Number(...)` antes de responder.
9. `/orders/events/:eventId/sales` está declarada **antes** que `/orders/:orderId`. No cambies el orden.

## Variables de entorno

| Variable | Ejemplo | Descripción |
|---|---|---|
| `PORT` | `3003` | Puerto HTTP |
| `LOG_LEVEL` | `info` | Nivel de log |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | PostgreSQL |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | `orders_db` / `orders_user` / … | Base propia |
| `EVENTS_URL` / `EVENTS_TIMEOUT_MS` | `http://localhost:3002` / `3000` | events |
| `PAYMENTS_URL` / `PAYMENTS_TIMEOUT_MS` | `http://localhost:3004` / `5000` | payments |
| `TICKETS_URL` / `TICKETS_TIMEOUT_MS` | `http://localhost:3005` / `10000` | tickets |
| `NOTIFICATIONS_URL` / `NOTIFICATIONS_TIMEOUT_MS` | `http://localhost:3006` / `3000` | notifications |
| `JWT_SECRET` | 32 caracteres o más | Secreto compartido |
| `INTERNAL_API_KEY` | … | Token interno compartido |

## Cómo ejecutarlo

**Requisitos:** Node.js 20 o superior (trae `fetch` incluido), y PostgreSQL con `orders_db` creada (ver [infra/postgres/init.sql](../../infra/postgres/init.sql)).

```bash
cp .env.example .env
npm install
psql -h localhost -U orders_user -d orders_db -f sql/schema.sql
npm run dev
```

## Cómo probarlo

```bash
curl http://localhost:3003/health

# Necesitas un token de cliente emitido por auth y un evento publicado en events
curl -X POST http://localhost:3003/orders -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{"eventId":"<eventId>","sectorId":"<sectorId>","quantity":2,"card":{"number":"4111111111111111","holder":"ANA","expiry":"12/28","cvv":"123"}}'

# Pago rechazado: tarjeta terminada en 0000 → 402, y el cupo debe volver en events
```

Mientras los otros grupos terminan sus servicios, puedes simularlos con servidores Express pequeños que respondan lo mismo que dice cada contrato.
