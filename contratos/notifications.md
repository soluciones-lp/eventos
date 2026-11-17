# Contrato de `notifications` (grupo 7)

> Antes de leer esto, lee [00-acuerdos-globales.md](00-acuerdos-globales.md).
> Es un **servicio interno**: Nginx no lo publica, y en la v1 solo lo llama `orders`.
> No tiene base de datos: solo escribe en sus logs. Los correos se envían a **Mailpit**, que los muestra en `http://<servidor>:8025`.

## POST `/notifications/order-confirmation` (requiere `X-Internal-Token`)

```json
{
  "to": { "email": "ana@correo.com", "name": "Ana Pérez" },
  "orderId": "o1...",
  "eventName": "Concierto X",
  "eventDate": "2026-12-05T21:00:00Z",
  "venue": "Estadio Hernando Siles",
  "sectorName": "VIP",
  "quantity": 2,
  "total": 600.00,
  "currency": "BOB",
  "ticketCodes": ["EY-8F3K2QXA", "EY-9A7M1ZPC"]
}
```

| Código | Cuerpo |
|---|---|
| `202` | `{ "status": "sent", "messageId": "<id de nodemailer>" }` |
| `400` | `VALIDATION_ERROR` |
| `502` | `SMTP_ERROR`: Mailpit no respondió |

**Contenido del correo:**
- Asunto: `Tus entradas para Concierto X`.
- Cuerpo: datos del evento, sector, cantidad, total en formato `Bs 600,00` y los códigos de las entradas.
- **Un enlace a `{WEB_URL}/mis-entradas`**, donde el cliente descarga sus PDF.

## POST `/notifications/welcome` (requiere `X-Internal-Token`, opcional)

```json
{ "to": { "email": "ana@correo.com", "name": "Ana Pérez" } }
```

```
202 → { "status": "sent", "messageId": "..." }
```

En la v1 **nadie llama a esta ruta**, porque `auth` no se comunica con otros servicios. Queda lista para versiones posteriores.

---

## ⚠️ Reglas críticas

1. **El correo no adjunta los PDF.** Los PDF están en la carpeta de `tickets`, y ningún servicio lee archivos de otro. Por eso el correo lleva un enlace a la web.
2. **Si falla, falla rápido.** Usa timeouts cortos con SMTP (unos 3 s) y responde `502`. `orders` sigue con la compra aunque el correo falle.
3. Escribe en el log cada correo enviado o fallido, con el `orderId` y el `X-Request-Id`. **No escribas el contenido completo del correo.**
