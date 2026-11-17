# notifications: EntradasYa v1

| | |
|---|---|
| **Grupo** | 7 |
| **Tecnología** | Node.js 20 + Express + Nodemailer |
| **Puerto** | 3006 (**interno**: Nginx no lo publica) |
| **Base de datos** | Ninguna. Solo escribe en sus logs |
| **Contrato** | [contratos/notifications.md](../../contratos/notifications.md) y [acuerdos globales](../../contratos/00-acuerdos-globales.md) |

Envía los correos del sistema a **Mailpit**, que los muestra en `http://localhost:8025` sin enviarlos de verdad.

## Lo que ya está hecho en este esqueleto

- [x] La configuración se lee de variables de entorno (`src/config.js`).
- [x] Logs con fecha, nivel, servicio y `X-Request-Id`.
- [x] `GET /health`, que revisa la conexión SMTP con Mailpit.
- [x] Middleware `requireInternal`, que exige `X-Internal-Token`.
- [x] Transporte SMTP con timeouts cortos (`src/mailer.js`).
- [x] Las rutas del contrato declaradas, respondiendo `501`.

## Lo que te falta

- [x] `POST /notifications/order-confirmation`: validar el cuerpo, armar el correo y enviarlo.
- [x] La plantilla del correo, en HTML y en texto plano, con:
  - Asunto `Tus entradas para {eventName}`.
  - Fecha en formato local de Bolivia: `toLocaleString('es-BO', { timeZone: 'America/La_Paz' })`.
  - Total como `Bs 600,00`.
  - Los códigos de las entradas.
  - Un botón o enlace a `{WEB_URL}/mis-entradas`.
- [x] Opcional: `POST /notifications/welcome`.
- [x] Probado con Mailpit: 21 pruebas (contenido, formato Bs y hora de Bolivia en 24 h, HTML escapado, sin adjuntos, 502 rápido con Mailpit caído). Plantillas en `src/templates.js`.
- [ ] El pipeline de despliegue y la bitácora.

## ⚠️ Advertencias del contrato

1. **Es interno.** Toda ruta, excepto `/health`, exige `X-Internal-Token`. El esqueleto ya lo hace: no quites `requireInternal`.
2. **Responde `202`** cuando el correo se envía, y **`502 SMTP_ERROR`** cuando Mailpit falla. Falla **rápido**: `orders` espera como máximo 3 s y, si no respondes, sigue con la compra sin correo.
3. **No adjuntes los PDF.** Los tiene `tickets` en su propia carpeta, y ningún servicio lee archivos de otro. El correo lleva un enlace a la web.
4. El campo que recibes se llama `ticketCodes`: es un arreglo de textos.
5. En el log escribe `orderId`, destinatario y resultado. **No escribas el cuerpo del correo.**

## Variables de entorno

| Variable | Ejemplo | Descripción |
|---|---|---|
| `PORT` | `3006` | Puerto HTTP |
| `LOG_LEVEL` | `info` | Nivel de log |
| `SMTP_HOST` / `SMTP_PORT` | `localhost` / `1025` | Mailpit |
| `MAIL_FROM` | `EntradasYa <no-responder@entradasya.local>` | Remitente |
| `WEB_URL` | `http://localhost` | URL pública de la web |
| `INTERNAL_API_KEY` | … | Token interno compartido |

## Cómo ejecutarlo

**Requisitos:** Node.js 20 o superior, y Mailpit en ejecución. Mailpit se descarga como un solo binario desde https://mailpit.axllent.org y se inicia con `mailpit`. Escucha en el puerto 1025 (SMTP) y en el 8025 (web).

```bash
cp .env.example .env
npm install
npm run dev
```

## Cómo probarlo

```bash
curl http://localhost:3006/health

curl -X POST http://localhost:3006/notifications/order-confirmation \
  -H "Content-Type: application/json" -H "X-Internal-Token: <INTERNAL_API_KEY>" \
  -d '{"to":{"email":"ana@correo.com","name":"Ana Pérez"},"orderId":"11111111-1111-1111-1111-111111111111","eventName":"Concierto X","eventDate":"2026-12-05T21:00:00Z","venue":"Estadio Hernando Siles","sectorName":"VIP","quantity":2,"total":600.00,"currency":"BOB","ticketCodes":["EY-8F3K2QXA","EY-9A7M1ZPC"]}'
```

Luego abre http://localhost:8025 y revisa que llegó el correo.
