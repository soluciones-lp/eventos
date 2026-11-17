# Contrato de `tickets` (grupo 6)

> Antes de leer esto, lee [00-acuerdos-globales.md](00-acuerdos-globales.md).
> `tickets` **no llama a ningún servicio**. Lo llaman `orders` (para emitir entradas), `checkin` (para validar códigos) y la `web` (para listar y descargar).

## Objeto `Ticket`

```json
{
  "ticketId": "t1...",
  "code": "EY-8F3K2QXA",
  "orderId": "o1...",
  "userId": "b7e1...",
  "eventId": "e1...",
  "eventName": "Concierto X",
  "eventDate": "2026-12-05T21:00:00Z",
  "venue": "Estadio Hernando Siles",
  "sectorName": "VIP",
  "status": "valid",
  "downloadUrl": "/api/tickets/t1.../pdf",
  "createdAt": "2026-11-17T15:30:03Z"
}
```

- `status` puede ser `"valid"` o `"cancelled"`.
- Formato de `code`: `EY-` seguido de 8 caracteres en mayúsculas, con letras y números. Debe ser único.
- **El QR contiene solo el `code`.**

---

## Ruta interna (solo `orders`; requiere `X-Internal-Token`; Nginx la bloquea)

### POST `/tickets/batch`: emitir las entradas de una orden

```json
{
  "orderId": "o1...",
  "userId": "b7e1...",
  "eventId": "e1...",
  "eventName": "Concierto X",
  "eventDate": "2026-12-05T21:00:00Z",
  "venue": "Estadio Hernando Siles",
  "sectorName": "VIP",
  "quantity": 2
}
```

```
201 → { "orderId": "o1...", "tickets": [ Ticket, Ticket ] }
400 → VALIDATION_ERROR
```

Genera una entrada y un PDF con QR por cada unidad de `quantity`. Los PDF se guardan en la carpeta indicada por la variable `TICKETS_STORAGE_DIR`.

## Ruta interna (solo `checkin`; requiere `X-Internal-Token`; Nginx la bloquea)

### GET `/tickets/validate?code=EY-8F3K2QXA`

```
200 → { "ticketId": "t1...", "code": "EY-8F3K2QXA", "eventId": "e1...", "sectorName": "VIP", "status": "valid" }
404 → TICKET_NOT_FOUND
```

`tickets` **no sabe si la entrada ya se usó**: eso lo controla `checkin`. Solo responde si el código existe, a qué evento pertenece y si es válido.

## Rutas públicas (pasan por Nginx; requieren JWT con rol `cliente`)

### GET `/tickets/me`

Devuelve las entradas del usuario que hace la petición. Acepta el filtro opcional `?orderId=...`.

```
200 → { "items": [ Ticket, ... ] }
```

### GET `/tickets/{ticketId}/pdf`

```
200 → el archivo PDF, con Content-Type: application/pdf
      y Content-Disposition: attachment; filename="EY-8F3K2QXA.pdf"
404 → TICKET_NOT_FOUND   (también si la entrada es de otro usuario)
```

---

## ⚠️ Reglas críticas

1. **La emisión es idempotente por `orderId`.** Si `orders` repite la llamada, devuelve las mismas entradas y no crea nuevas. Antes de generar, busca si ya existen entradas con ese `order_id`.
2. **Un cliente solo descarga sus propias entradas.** Compara el `userId` de la entrada con el `sub` del JWT.
3. **Nota para la web:** un enlace `<a href>` no envía el header `Authorization`. La web descarga el PDF con `fetch` enviando el token y luego lo guarda como archivo (blob).
4. Los PDF se guardan en `TICKETS_STORAGE_DIR` con el nombre `{ticketId}.pdf`. La carpeta se lee de una variable de entorno y nunca se escribe en el código.
