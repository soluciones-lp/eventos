# events: EntradasYa v1

| | |
|---|---|
| **Grupo** | 3 |
| **Tecnología** | Python 3.11+ con FastAPI |
| **Puerto** | 3002 |
| **Base de datos** | `events_db` (usuario `events_user`) |
| **Contrato** | [contratos/events.md](../../contratos/events.md) y [acuerdos globales](../../contratos/00-acuerdos-globales.md) |

Administra el catálogo de eventos, los sectores y los cupos. **Nunca se vende más que el cupo disponible.**

## Lo que ya está hecho en este esqueleto

- [x] La configuración se lee de variables de entorno (`app/config.py`).
- [x] Logs con fecha UTC, nivel, servicio y `X-Request-Id`.
- [x] `GET /health`, que revisa la conexión a PostgreSQL.
- [x] Errores en el formato del contrato. FastAPI responde `{"detail": ...}` y valida con 422 por defecto; aquí ya está cambiado a `{"error", "message"}` y 400 (`app/errors.py`).
- [x] Dependencias `require_role(...)`, `optional_user` y `require_internal` (`app/security.py`).
- [x] Modelos Pydantic de los cuerpos (`app/models.py`).
- [x] Todas las rutas del contrato implementadas. 42 pruebas pasadas contra PostgreSQL 18, incluida una carrera de 10 compras simultáneas por 1 cupo (gana 1, agotado 9).
- [x] Tablas sugeridas en `sql/schema.sql`, incluida `reservations` para la idempotencia.

## Lo que te falta

- [x] Rutas públicas: cartelera, detalle, mis eventos, crear, editar, publicar y cancelar.
- [x] Rutas internas `reserve` y `release`, **siguiendo las reglas críticas**.
- [x] Una función que convierta una fila de la base al objeto `Event` del contrato: `camelCase`, `price` como número y `currency: "BOB"`.
- [x] Probar la concurrencia: dos reservas simultáneas por el último cupo deben dar **una** `200` y **una** `409`.
- [x] `psycopg` subido a 3.2.13: la 3.2.3 no se instala en Python 3.13+.
- [ ] El pipeline de despliegue y la bitácora.

## ⚠️ Advertencias del contrato

1. **La reserva es atómica.** Usa `UPDATE ... SET available = available - n WHERE id = ? AND available >= n RETURNING available`. **No hagas** un `SELECT` y después un `UPDATE`: con dos compras simultáneas se vende de más.
2. **La reserva y la liberación son idempotentes por `orderId`** (tabla `reservations`). `orders` puede reintentar la misma llamada.
3. **La reserva devuelve `unitPrice`, `eventName`, `sectorName`, `eventDate` y `venue`.** `orders` guarda esos datos y no vuelve a consultarte.
4. **`SOLD_OUT` responde con `409`** y `message: "Agotado"`. La web muestra ese texto.
5. **Las rutas `reserve` y `release` son internas**: exigen `X-Internal-Token`, y Nginx las bloquea desde afuera.
6. `GET /events` muestra **solo los eventos publicados**. Los borradores solo los ve su dueño.
7. `/events/mine` va **antes** que `/events/{event_id}` en `main.py`. Ya está así: no cambies el orden.
8. Los campos del JSON van en `camelCase` (`eventId`, `imageUrl`) aunque las columnas de la base estén en `snake_case`.
9. Usa `Decimal` para el dinero, nunca `float`.

## Variables de entorno

| Variable | Ejemplo | Descripción |
|---|---|---|
| `PORT` | `3002` | Puerto HTTP |
| `LOG_LEVEL` | `info` | Nivel de log |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | PostgreSQL |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | `events_db` / `events_user` / … | Base propia |
| `JWT_SECRET` | 32 caracteres o más | Secreto compartido |
| `INTERNAL_API_KEY` | … | Token interno compartido |

## Cómo ejecutarlo

**Requisitos:** Python 3.11 o superior, y PostgreSQL con `events_db` creada (ver [infra/postgres/init.sql](../../infra/postgres/init.sql)).

```bash
cp .env.example .env
python -m venv .venv
source .venv/bin/activate        # En Windows: .venv\Scripts\activate
pip install -r requirements.txt
psql -h localhost -U events_user -d events_db -f sql/schema.sql
python -m app.main
```

Con el servicio en ejecución, la documentación interactiva queda en http://localhost:3002/docs.

## Cómo probarlo

```bash
curl http://localhost:3002/health
curl http://localhost:3002/events

# Crear un evento (necesitas un token de organizador emitido por auth)
curl -X POST http://localhost:3002/events -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{"name":"Concierto X","date":"2026-12-05T21:00:00Z","venue":"Estadio","sectors":[{"name":"VIP","price":300,"capacity":50}]}'

# Reservar (llamada interna, la misma que hará orders)
curl -X POST http://localhost:3002/events/<eventId>/sectors/<sectorId>/reserve \
  -H "X-Internal-Token: <INTERNAL_API_KEY>" -H "Content-Type: application/json" \
  -d '{"orderId":"11111111-1111-1111-1111-111111111111","quantity":2}'
```
