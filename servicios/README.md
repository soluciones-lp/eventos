# Esqueletos de los servicios de EntradasYa v1

Cada carpeta es el **punto de partida** de un grupo. Ya tiene resuelto lo que exigen los acuerdos globales:

- Configuración por variables de entorno.
- Logs con fecha, nivel y `X-Request-Id`.
- `/health`, que revisa la base de datos.
- Formato de error común.
- Validación del JWT y del token interno.

Además, todas las rutas del contrato están declaradas y responden `501 NOT_IMPLEMENTED` hasta que se programen.

| Grupo | Carpeta | Tecnología | Puerto |
|---|---|---|---|
| 2 | [auth/](auth/) | Node.js + Express | 3001 |
| 3 | [events/](events/) | Python + FastAPI | 3002 |
| 4 | [orders/](orders/) | Node.js + Express | 3003 |
| 5 | [payments/](payments/) | Go | 3004 |
| 6 | [tickets/](tickets/) | Python + FastAPI | 3005 |
| 7 | [notifications/](notifications/) | Node.js + Express | 3006 |
| 8 | [checkin/](checkin/) | Go | 3007 |

## Qué hace cada grupo

1. Copia **su carpeta** y la carpeta [`contratos/`](../contratos/) a su propio repositorio.
2. Lee el `README.md` de su servicio: tiene **lo que falta** y las **advertencias del contrato**.
3. Programa reemplazando cada `notImplemented` o `not_implemented(...)` por la lógica real.
4. Prueba con los `curl` del README y verifica que `/health` responde `200`.

## Valores que TODOS deben compartir

Acuérdenlos en clase y compártanlos **por un canal privado, nunca en el repositorio**:

| Variable | Regla |
|---|---|
| `JWT_SECRET` | El mismo en los 7 servicios, de 32 caracteres o más |
| `INTERNAL_API_KEY` | El mismo en los 7 servicios |
| Contraseñas de la base | Una por servicio, según [infra/postgres/init.sql](../infra/postgres/init.sql) |

## Infraestructura compartida

- [infra/postgres/init.sql](../infra/postgres/init.sql): crea las 6 bases y sus usuarios.
- [infra/nginx/entradasya.conf](../infra/nginx/entradasya.conf): gateway con las rutas públicas, y las internas bloqueadas.
- Mailpit: un solo binario, https://mailpit.axllent.org (puertos 1025 y 8025).
