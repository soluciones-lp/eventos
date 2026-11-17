# Contrato de `checkin` (grupo 8)

> Antes de leer esto, lee [00-acuerdos-globales.md](00-acuerdos-globales.md).
> `checkin` llama a `tickets` para validar los códigos. Lo llama la `web`, desde la pantalla del portero y desde la del organizador.

## POST `/checkin/scan` (requiere JWT con rol `portero`)

```json
{ "code": "EY-8F3K2QXA", "eventId": "e1..." }
```

`eventId` es el evento en el que está trabajando el portero. Lo elige en la web, a partir de la cartelera.

**200: el escaneo se procesó.** El resultado va en `result`. Un ingreso rechazado **no** es un error HTTP: el servicio funcionó y la respuesta fue "no pasa".

Ingreso permitido:
```json
{
  "result": "allowed",
  "message": "Ingreso permitido",
  "code": "EY-8F3K2QXA",
  "ticketId": "t1...",
  "eventId": "e1...",
  "sectorName": "VIP",
  "checkedInAt": "2026-12-05T20:15:00Z"
}
```

Ingreso rechazado:
```json
{
  "result": "rejected",
  "reason": "ALREADY_USED",
  "message": "Entrada ya utilizada",
  "code": "EY-8F3K2QXA",
  "firstCheckInAt": "2026-12-05T19:58:00Z"
}
```

| `reason` | `message` | Cuándo |
|---|---|---|
| `INVALID_CODE` | Código inválido | `tickets` respondió 404 |
| `WRONG_EVENT` | La entrada es de otro evento | El `eventId` de la entrada no coincide con el del portero |
| `TICKET_CANCELLED` | Entrada anulada | `status` es distinto de `valid` |
| `ALREADY_USED` | Entrada ya utilizada | Ya existe un ingreso con esa entrada. Incluye `firstCheckInAt` |

| Código HTTP | `error` |
|---|---|
| 400 | `VALIDATION_ERROR` |
| 503 | `SERVICE_UNAVAILABLE`: `tickets` no responde. **No dejes pasar a nadie si no pudiste validar** |

## GET `/checkin/events/{eventId}/stats` (requiere JWT con rol `portero` u `organizador`)

```json
{ "eventId": "e1...", "checkedIn": 152, "lastCheckInAt": "2026-12-05T20:15:00Z" }
```

---

## ⚠️ Reglas críticas

1. **Nunca se registran dos ingresos con la misma entrada,** aunque dos porteros la escaneen en el mismo instante. Usa una restricción `UNIQUE (ticket_id)` en la tabla de ingresos e intenta el `INSERT` directamente. Si la base devuelve un error de clave duplicada, la entrada ya se usó: lee la fecha del primer ingreso y responde `ALREADY_USED`.
2. Cada ingreso guarda la fecha y hora, el portero (el `sub` del JWT) y el evento.
3. Llama a `tickets` con `X-Internal-Token` y con un timeout de 3 s.
