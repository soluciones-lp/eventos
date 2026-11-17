# Contrato de `events` (grupo 3)

> Antes de leer esto, lee [00-acuerdos-globales.md](00-acuerdos-globales.md).
> `events` **no llama a ningún servicio**. Lo llaman la `web` (rutas públicas) y `orders` (rutas internas).

## Objeto `Event`

```json
{
  "eventId": "e1...",
  "organizerId": "u9...",
  "name": "Concierto X",
  "description": "Gira 2026",
  "date": "2026-12-05T21:00:00Z",
  "venue": "Estadio Hernando Siles",
  "imageUrl": "https://ejemplo.com/afiche.jpg",
  "status": "published",
  "sectors": [
    { "sectorId": "s1...", "name": "VIP", "price": 300.00, "capacity": 50, "available": 30 },
    { "sectorId": "s2...", "name": "General", "price": 100.00, "capacity": 500, "available": 410 }
  ],
  "currency": "BOB",
  "createdAt": "2026-11-17T15:00:00Z"
}
```

- `status` puede ser `"draft"`, `"published"` o `"cancelled"`.
- `imageUrl` es una URL en texto. En la v1 no se suben archivos; el almacenamiento de objetos llega en versiones posteriores.

---

## Rutas públicas (pasan por Nginx)

### GET `/events`: cartelera

No requiere token. Devuelve **solo los eventos publicados**, ordenados por fecha.

```
200 → { "items": [ Event, ... ] }
```

### GET `/events/{eventId}`: detalle de un evento

No requiere token.

- Los eventos en borrador solo los ve su organizador, enviando su JWT. Para cualquier otra persona responde `404 EVENT_NOT_FOUND`.
- `orders` también usa esta ruta reenviando el token del organizador, para saber de quién es el evento.

```
200 → Event
404 → EVENT_NOT_FOUND
```

### GET `/events/mine`: eventos del organizador

Requiere rol `organizador`. Devuelve todos sus eventos, en cualquier estado.

```
200 → { "items": [ Event, ... ] }
```

⚠️ En el código, esta ruta debe declararse **antes** que `/events/{eventId}`. Si no, el framework interpreta `mine` como si fuera un id.

### POST `/events`: crear un evento

Requiere rol `organizador`. El evento se crea en estado `draft`.

```json
{
  "name": "Concierto X",
  "description": "Gira 2026",
  "date": "2026-12-05T21:00:00Z",
  "venue": "Estadio Hernando Siles",
  "imageUrl": "https://ejemplo.com/afiche.jpg",
  "sectors": [
    { "name": "VIP", "price": 300.00, "capacity": 50 },
    { "name": "General", "price": 100.00, "capacity": 500 }
  ]
}
```

**Validaciones:**
- La fecha debe ser futura.
- Debe haber al menos un sector.
- `price` debe ser mayor a 0 y `capacity` mayor o igual a 1.

```
201 → Event
400 → VALIDATION_ERROR
```

### PATCH `/events/{eventId}`: editar un evento

Requiere rol `organizador` y ser el **dueño** del evento.

- Se pueden enviar solo los campos que cambian.
- **Los sectores solo se pueden editar mientras el evento está en `draft`.** Una vez publicado, solo se pueden cambiar `description`, `imageUrl`, `venue` y `date`.

```
200 → Event
403 → FORBIDDEN            (el evento es de otro organizador)
409 → EVENT_NOT_EDITABLE   (se intentó cambiar sectores de un evento publicado)
```

### POST `/events/{eventId}/publish` y POST `/events/{eventId}/cancel`

Requieren rol `organizador` y ser el dueño del evento.

- `publish` solo funciona si el evento está en `draft`.
- `cancel` funciona desde `draft` o desde `published`.

```
200 → Event
409 → INVALID_STATUS
```

---

## Rutas internas (solo `orders`; requieren `X-Internal-Token`; Nginx las bloquea)

### POST `/events/{eventId}/sectors/{sectorId}/reserve`

```json
{ "orderId": "o1...", "quantity": 2 }
```

**200: reserva hecha.** La respuesta trae los datos que `orders` guarda en la orden. Así el precio queda fijo en el momento de la compra.

```json
{
  "orderId": "o1...",
  "eventId": "e1...",
  "sectorId": "s1...",
  "quantity": 2,
  "unitPrice": 300.00,
  "currency": "BOB",
  "eventName": "Concierto X",
  "sectorName": "VIP",
  "eventDate": "2026-12-05T21:00:00Z",
  "venue": "Estadio Hernando Siles",
  "remaining": 28
}
```

| Código | `error` |
|---|---|
| 404 | `EVENT_NOT_FOUND` / `SECTOR_NOT_FOUND` |
| 409 | `SOLD_OUT`, con `message: "Agotado"` y `details: { "available": 1 }` |
| 422 | `EVENT_NOT_AVAILABLE` (el evento no está publicado) |

### POST `/events/{eventId}/sectors/{sectorId}/release`

```json
{ "orderId": "o1..." }
```

```
200 → { "orderId": "o1...", "released": 2 }
```

---

## ⚠️ Reglas críticas

1. **Nunca se vende más que el cupo.** La reserva debe ser **atómica**:
   ```sql
   UPDATE sectors SET available = available - $1
   WHERE id = $2 AND available >= $1
   RETURNING available;
   ```
   Si no se actualizó ninguna fila, no hay cupo: responde `409 SOLD_OUT`. **No hagas "primero leo, después resto"**: con dos compras simultáneas se vende de más.
2. **La reserva es idempotente por `orderId`.** Guarda cada reserva en una tabla `reservations` con `order_id` como clave única. Si llega el mismo `orderId` otra vez, devuelve la misma respuesta sin volver a descontar.
3. **La liberación también es idempotente.** Liberar una reserva ya liberada, o una que no existe, responde `200` con `released: 0`.
