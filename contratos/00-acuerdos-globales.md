# Acuerdos globales de EntradasYa v1 (BORRADOR 0.2)

> Estas reglas valen para **los 8 servicios**. Si tu servicio no las cumple, la integración falla aunque tu servicio funcione solo.
> Los contratos de cada servicio están en los demás archivos de esta carpeta.

---

## 1. Formato de los datos

| Tema | Regla | Ejemplo |
|---|---|---|
| Formato | JSON, con el header `Content-Type: application/json` | |
| Nombres de campos | `camelCase` y en inglés | `eventId`, `createdAt` |
| Identificadores | UUID en texto | `"3f2b8c1e-9a4d-4e2b-8f1a-1c2d3e4f5a6b"` |
| Fechas | ISO 8601 en UTC | `"2026-12-05T21:00:00Z"` |
| Dinero | Número con 2 decimales, más el campo `currency` | `"price": 150.00, "currency": "BOB"` |
| Moneda | Siempre **bolivianos**: `"BOB"`. La web lo muestra como `Bs 150,00` | |
| Estados (enums) | Texto en inglés y en minúsculas | `"paid"`, `"published"` |
| Roles | **Excepción:** van en español, como dice el README | `"cliente"`, `"organizador"`, `"portero"` |

**En la base de datos, el dinero se guarda como `NUMERIC(10,2)`, nunca como `float`.** Los `float` generan errores de redondeo con los decimales.

## 2. Formato de error (igual en todos los servicios)

Toda respuesta 4xx o 5xx tiene este cuerpo:

```json
{
  "error": "SOLD_OUT",
  "message": "Agotado",
  "details": { "available": 1 }
}
```

- `error`: código fijo en MAYÚSCULAS. **Los programas deciden según este campo**, nunca según `message`.
- `message`: texto en español para mostrarlo al usuario.
- `details`: opcional.

Códigos comunes a todos los servicios:

| HTTP | `error` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Falta un campo, el tipo es incorrecto o el JSON está mal formado |
| 401 | `UNAUTHORIZED` | Falta el token o es inválido, o falta el token interno |
| 403 | `FORBIDDEN` | El token es válido, pero el rol no tiene permiso o el recurso es de otro usuario |
| 404 | `NOT_FOUND` | La ruta o el recurso no existe. También hay variantes específicas, como `EVENT_NOT_FOUND` |
| 500 | `INTERNAL_ERROR` | Error no controlado. **Nunca se devuelve el stack trace al cliente** |
| 501 | `NOT_IMPLEMENTED` | Ruta del esqueleto que todavía no se programó |
| 503 | `SERVICE_UNAVAILABLE` | Un servicio del que dependo no responde |

**Regla de oro:** si recibes un `error` que no conoces, trátalo como un error genérico y no dejes que tu programa se caiga.

## 3. Autenticación con JWT (emitido por `auth`)

- El token viaja en el header `Authorization: Bearer <token>`.
- Algoritmo **HS256**, firmado con la variable de entorno `JWT_SECRET`.
- `JWT_SECRET` es **el mismo en todos los servicios** y debe tener **al menos 32 caracteres**, porque .NET rechaza claves más cortas.
- Duración: 24 horas.
- Contenido (payload) obligatorio:

```json
{
  "sub": "b7e1c2d3-...",
  "name": "Ana Pérez",
  "email": "ana@correo.com",
  "role": "cliente",
  "iat": 1763400000,
  "exp": 1763486400
}
```

| Campo | Significado |
|---|---|
| `sub` | id del usuario (UUID en texto) |
| `role` | `"cliente"`, `"organizador"` o `"portero"`, exactamente así |
| `email` y `name` | Van en el token porque `orders` los necesita para el correo, y `auth` no recibe llamadas de otros servicios |

- Cada servicio **valida el token por su cuenta** con `JWT_SECRET`. Nadie llama a `auth` para verificar un token.
- Si el token falta, es inválido o venció, la respuesta es `401 UNAUTHORIZED`. Si el rol no tiene permiso, es `403 FORBIDDEN`.

## 4. Llamadas internas (de un servicio a otro)

- Llevan el header `X-Internal-Token: <INTERNAL_API_KEY>`. El valor es el mismo en todos los servicios y se lee de una variable de entorno.
- Las rutas internas responden `401` si el header falta o no coincide.
- Nginx **no publica** las rutas internas (sección 7).

## 5. Seguimiento de una petición (`X-Request-Id`)

- Nginx genera un `X-Request-Id` por cada petición.
- Cada servicio **lo reenvía** en las llamadas que hace a otros servicios y **lo escribe en sus logs**.
- Si una petición llega sin él, el servicio genera uno.
- Así se puede seguir una compra completa buscando ese id en los logs de todos los servicios.

## 6. Chequeo de salud

```
GET /health   (ruta pública, sin token)

200 → { "status": "ok",   "checks": { "db": "ok" } }
503 → { "status": "fail", "checks": { "db": "fail" } }
```

`notifications` no tiene base de datos, así que revisa su conexión con Mailpit: `"checks": { "smtp": "ok" }`.

## 7. Puertos y rutas en Nginx

| Servicio | Puerto | Ruta pública en Nginx | Llega al servicio como |
|---|---|---|---|
| web | estáticos | `/` | — |
| auth | 3001 | `/api/auth/...` | `/auth/...` |
| events | 3002 | `/api/events/...` | `/events/...` |
| orders | 3003 | `/api/orders/...` | `/orders/...` |
| payments | 3004 | **no se publica** | — |
| tickets | 3005 | `/api/tickets/...` | `/tickets/...` |
| notifications | 3006 | **no se publica** | — |
| checkin | 3007 | `/api/checkin/...` | `/checkin/...` |
| PostgreSQL | 5432 | no se publica | — |
| Mailpit | 1025 (SMTP) y 8025 (web) | 8025 solo para revisar los correos | — |

Nginx **bloquea** estas rutas internas aunque pertenezcan a servicios públicos:

- `/api/events/.../reserve`
- `/api/events/.../release`
- `/api/tickets/batch`
- `/api/tickets/validate`

La configuración propuesta está en [`infra/nginx/entradasya.conf`](../infra/nginx/entradasya.conf).

## 8. Variables de entorno (los mismos nombres en todos los servicios)

| Variable | Uso |
|---|---|
| `PORT` | Puerto del servicio |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Conexión a la base propia del servicio |
| `JWT_SECRET` | Secreto compartido del JWT (32 caracteres o más) |
| `INTERNAL_API_KEY` | Token de las llamadas internas |
| `LOG_LEVEL` | `debug`, `info`, `warn` o `error` |
| `EVENTS_URL`, `PAYMENTS_URL`, `TICKETS_URL`, `NOTIFICATIONS_URL` | Dirección de otros servicios, por ejemplo `http://localhost:3002` |

**Nunca se sube el archivo `.env` al repositorio.** Solo se sube `.env.example`.

## 9. Timeouts

Toda llamada a otro servicio tiene un tiempo máximo de espera. Si se cumple, se responde `503 SERVICE_UNAVAILABLE`.

| Llamada | Timeout |
|---|---|
| orders → events | 3 s |
| orders → payments | 5 s |
| orders → tickets | 10 s (genera PDF) |
| orders → notifications | 3 s |
| checkin → tickets | 3 s |

## 10. Logs

- Se escriben en la consola (stdout).
- Cada línea incluye **fecha, nivel y mensaje**, y el `X-Request-Id` cuando existe.

```
2026-11-17T15:30:00Z INFO [orders] [8f1a-...] POST /orders 201 812ms
```

- **Nunca** se registran contraseñas, tokens completos ni números de tarjeta.

## 11. Idempotencia

Las operaciones internas que cambian datos son **idempotentes por `orderId`**. Si se reciben dos veces con el mismo `orderId`, devuelven el mismo resultado sin repetir el efecto.

| Operación | Si llega repetida |
|---|---|
| `events` reserve | No descuenta cupos de nuevo |
| `events` release | No libera cupos de más |
| `payments` charge | No cobra dos veces |
| `tickets` batch | No crea entradas duplicadas |

Esto permite que `orders` reintente una llamada que se quedó sin respuesta sin causar problemas.

---

## 12. Cómo se cambia un contrato

**Se puede cambiar, pero nunca rompiendo a quien ya lo usa.**

| Tipo de cambio | Ejemplos | Qué hacer |
|---|---|---|
| **Compatible** | Agregar un campo a una respuesta, un campo opcional a una petición, una ruta nueva | Avisar a los grupos afectados y anotarlo en el historial |
| **Que rompe** | Renombrar o quitar un campo, cambiar un tipo, volver obligatorio un campo opcional, cambiar una ruta | Acordarlo **con todos los grupos afectados** antes de programarlo. Si ya está en uso, publicar `/v2` y mantener la versión anterior un tiempo |

**Para que los cambios compatibles no rompan nada, todos los servicios ignoran los campos JSON que no conocen**, en vez de responder con error.

## 13. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-11-17 | Primer borrador (solo `orders`) |
| 0.2 | 2026-11-17 | Acuerdos globales separados; contratos de los 7 servicios; moneda BOB; `/health` con `checks` |

## 14. Preguntas abiertas para la clase

1. **Registro de roles:** ¿cualquiera puede registrarse como organizador o portero? La propuesta está en `auth.md`.
2. **Cancelaciones:** el README menciona el estado `cancelled`, pero no dice quién cancela ni qué pasa con las órdenes de un evento cancelado.
3. **Correo de bienvenida:** es opcional, y `auth` no llama a nadie. ¿Se omite en la v1?
4. **¿Se aprueban los puertos y rutas de la sección 7?**
