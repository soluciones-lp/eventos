# Contrato de `orders` (grupo 4)

> Antes de leer esto, lee [00-acuerdos-globales.md](00-acuerdos-globales.md).
> `orders` es el servicio que **coordina la compra**: llama a `events`, `payments`, `tickets` y `notifications`. Lo llama la `web`.

## Objeto `Order`

```json
{
  "orderId": "o1...",
  "userId": "b7e1...",
  "status": "paid",
  "eventId": "e1...",
  "eventName": "Concierto X",
  "eventDate": "2026-12-05T21:00:00Z",
  "venue": "Estadio Hernando Siles",
  "sectorId": "s1...",
  "sectorName": "VIP",
  "quantity": 2,
  "unitPrice": 300.00,
  "total": 600.00,
  "currency": "BOB",
  "cardLast4": "1111",
  "tickets": [
    { "ticketId": "t1...", "code": "EY-8F3K2QXA", "downloadUrl": "/api/tickets/t1.../pdf" }
  ],
  "emailSent": true,
  "createdAt": "2026-11-17T15:30:00Z",
  "updatedAt": "2026-11-17T15:30:04Z"
}
```

`status` puede ser `"pending"`, `"paid"`, `"rejected"` o `"cancelled"`.

---

## Rutas públicas (pasan por Nginx)

### POST `/orders`: comprar

Requiere rol `cliente`. Acepta el header opcional `Idempotency-Key: <uuid>`: la web lo genera una vez por cada intento de compra, y si el usuario hace doble clic no se crean dos órdenes.

```json
{
  "eventId": "e1...",
  "sectorId": "s1...",
  "quantity": 2,
  "card": { "number": "4111111111111111", "holder": "ANA PEREZ", "expiry": "12/28", "cvv": "123" }
}
```

| Código | Cuándo | Cuerpo |
|---|---|---|
| 201 | Compra completada | `Order` con `status: "paid"` |
| 400 | `quantity` fuera del rango 1 a 6, o faltan datos | `VALIDATION_ERROR` |
| 402 | Pago rechazado | `PAYMENT_REJECTED`, con `details.orderId` |
| 404 | El evento o el sector no existe | `EVENT_NOT_FOUND` / `SECTOR_NOT_FOUND` |
| 409 | No hay cupo | `SOLD_OUT`, con `message: "Agotado"` y `details.available` |
| 422 | El evento no está publicado | `EVENT_NOT_AVAILABLE` |
| 503 | `events` o `payments` no responden | `SERVICE_UNAVAILABLE` |

### GET `/orders/me`: mis compras

Requiere rol `cliente`. Devuelve las órdenes de la más reciente a la más antigua.

```
200 → { "items": [ Order, ... ] }
```

### GET `/orders/{orderId}`: detalle de una compra

Requiere rol `cliente` y que la orden sea suya.

```
200 → Order
404 → ORDER_NOT_FOUND   (también si la orden es de otro usuario)
```

### GET `/orders/events/{eventId}/sales`: ventas de un evento

Requiere rol `organizador` y ser el dueño del evento.

```json
{
  "eventId": "e1...",
  "ticketsSold": 120,
  "revenue": 18000.00,
  "currency": "BOB",
  "bySector": [
    { "sectorId": "s1...", "sectorName": "VIP", "ticketsSold": 20, "revenue": 6000.00 }
  ]
}
```

- Para comprobar que el evento es del organizador, `orders` llama a `GET /events/{eventId}` reenviando el header `Authorization` del organizador, y compara `organizerId` con el `sub` del token. Si no coinciden, responde `403 FORBIDDEN`.
- Solo cuenta las órdenes con estado `paid`.

---

## Llamadas que hace `orders`

Todas llevan `X-Internal-Token` y `X-Request-Id`. Los detalles de cada una están en el contrato del servicio llamado.

| Paso | Llamada | Timeout | Contrato |
|---|---|---|---|
| 1 | `POST {EVENTS_URL}/events/{eventId}/sectors/{sectorId}/reserve` | 3 s | [events.md](events.md) |
| 2 | `POST {PAYMENTS_URL}/payments` | 5 s | [payments.md](payments.md) |
| 2b | `POST {EVENTS_URL}/events/{eventId}/sectors/{sectorId}/release` (si el pago falla) | 3 s | [events.md](events.md) |
| 3 | `POST {TICKETS_URL}/tickets/batch` | 10 s | [tickets.md](tickets.md) |
| 4 | `POST {NOTIFICATIONS_URL}/notifications/order-confirmation` | 3 s | [notifications.md](notifications.md) |

`email` y `name` del destinatario se toman del JWT del cliente.

## Flujo y manejo de errores

```
web ──POST /orders──► orders
                        │ 0. guarda la orden con status "pending"
                        │ 1. events.reserve ─────── 409 → orden "rejected", responde 409 SOLD_OUT
                        │ 2. payments.charge ────── rejected → events.release, orden "rejected", responde 402
                        │    (orden "paid")
                        │ 3. tickets.batch
                        │ 4. notifications ──────── si falla → emailSent=false; la compra sigue válida
                        ▼
                     201 Order
```

| Falla | Qué hace `orders` | Estado final | Respuesta |
|---|---|---|---|
| `events` responde 409 | Nada más | `rejected` | 409 `SOLD_OUT` |
| `events` no responde | Llama a `release` por si la reserva sí se hizo (es seguro porque es idempotente) | `rejected` | 503 |
| Pago rechazado | `events.release` | `rejected` | 402 `PAYMENT_REJECTED` |
| `payments` no responde | Reintenta **una vez** con el mismo `orderId` (no cobra doble porque es idempotente). Si vuelve a fallar, llama a `release` | `rejected` | 503 |
| `tickets` falla | Deja la orden pagada con `tickets: []`. Cuando el cliente consulta `GET /orders/{id}`, vuelve a pedir las entradas (idempotente) | `paid` | 201 |
| `notifications` falla o está apagado | Registra el error en el log y marca `emailSent: false` | `paid` | 201 |

---

## ⚠️ Reglas críticas

1. **Nunca se guarda el número completo de la tarjeta ni el CVV.** Solo `cardLast4`. Tampoco se escriben en los logs.
2. **El `orderId` se genera antes de llamar a los demás servicios** y se envía en todas las llamadas. En él se basa la idempotencia de todo el sistema.
3. **Toda llamada tiene timeout.** Un servicio colgado no puede dejar a la web esperando para siempre.
4. **Si `notifications` está apagado, la compra igual se completa.** Es el criterio de aceptación 3.
5. El precio se toma de la respuesta de `reserve`, **nunca de lo que envía la web**.
