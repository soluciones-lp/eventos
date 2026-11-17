# tickets: EntradasYa v1

| | |
|---|---|
| **Grupo** | 6 |
| **Tecnología** | Python 3.11+ con FastAPI, ReportLab (PDF) y qrcode |
| **Puerto** | 3005 |
| **Base de datos** | `tickets_db` (usuario `tickets_user`) y la carpeta `TICKETS_STORAGE_DIR` |
| **Contrato** | [contratos/tickets.md](../../contratos/tickets.md) y [acuerdos globales](../../contratos/00-acuerdos-globales.md) |

Genera las entradas con un código único y un PDF con QR, y valida los códigos cuando `checkin` los consulta.

## Lo que ya está hecho en este esqueleto

- [x] La configuración se lee de variables de entorno. La carpeta de los PDF se crea al arrancar.
- [x] Logs, `X-Request-Id` y formato de error del contrato.
- [x] `GET /health`, que revisa la base **y** que se pueda escribir en la carpeta.
- [x] Dependencias `require_role` y `require_internal`.
- [x] **La generación del código y del PDF con QR ya funciona** (`app/pdf.py`): `new_code()` y `generate_ticket_pdf(...)`.
- [x] Las rutas del contrato declaradas, respondiendo `501`.
- [x] Tabla sugerida en `sql/schema.sql`.

## Lo que te falta

- [x] `POST /tickets/batch`: crear las entradas, generar los PDF y responder la lista.
- [x] `GET /tickets/validate?code=...` para `checkin`.
- [x] `GET /tickets/me` y `GET /tickets/{id}/pdf` para la web.
- [x] Una función que convierta una fila de la base al objeto `Ticket` del contrato (`camelCase` y `downloadUrl`).
- [x] Probado contra PostgreSQL 18: 22 pruebas, incluidas 5 emisiones simultáneas de la misma orden (1 sola tanda) y la regeneración de un PDF borrado. `psycopg` subido a 3.2.13 para Python 3.13+.
- [ ] El pipeline de despliegue y la bitácora.

## ⚠️ Advertencias del contrato

1. **`batch` es idempotente por `orderId`.** Si `orders` reintenta, devuelve las mismas entradas y no crea nuevas.
2. **El QR contiene solo el código** (`EY-XXXXXXXX`). `checkin` recibe ese texto tal cual.
3. **`validate` no decide si la entrada ya se usó**: eso lo controla `checkin`. Solo responde si el código existe, a qué evento pertenece y su `status`.
4. **Un cliente solo descarga sus propias entradas.** Compara `user_id` con el `sub` del JWT. Si no coinciden, responde `404`, no `403`.
5. `batch` y `validate` son **internas** (`X-Internal-Token`), y Nginx las bloquea desde afuera.
6. **`orders` espera como máximo 10 s.** Si la generación de 6 PDF tarda más, `orders` lo considera una falla.
7. La carpeta se lee de `TICKETS_STORAGE_DIR` y nunca se escribe en el código. En el servidor, el usuario que ejecuta el servicio debe tener permiso de escritura sobre ella.
8. `/tickets/validate` y `/tickets/me` están declaradas **antes** que `/tickets/{ticket_id}/pdf`. No cambies el orden.

## Variables de entorno

| Variable | Ejemplo | Descripción |
|---|---|---|
| `PORT` | `3005` | Puerto HTTP |
| `LOG_LEVEL` | `info` | Nivel de log |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | PostgreSQL |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | `tickets_db` / `tickets_user` / … | Base propia |
| `TICKETS_STORAGE_DIR` | `./storage` o `/var/lib/entradasya/tickets` | Carpeta de los PDF |
| `JWT_SECRET` | 32 caracteres o más | Secreto compartido |
| `INTERNAL_API_KEY` | … | Token interno compartido |

## Cómo ejecutarlo

```bash
cp .env.example .env
python -m venv .venv
source .venv/bin/activate        # En Windows: .venv\Scripts\activate
pip install -r requirements.txt
psql -h localhost -U tickets_user -d tickets_db -f sql/schema.sql
python -m app.main
```

Documentación interactiva: http://localhost:3005/docs

## Cómo probarlo

```bash
curl http://localhost:3005/health

curl -X POST http://localhost:3005/tickets/batch -H "X-Internal-Token: <INTERNAL_API_KEY>" -H "Content-Type: application/json" \
  -d '{"orderId":"11111111-1111-1111-1111-111111111111","userId":"22222222-2222-2222-2222-222222222222","eventId":"33333333-3333-3333-3333-333333333333","eventName":"Concierto X","eventDate":"2026-12-05T21:00:00Z","venue":"Estadio","sectorName":"VIP","quantity":2}'

curl "http://localhost:3005/tickets/validate?code=EY-XXXXXXXX" -H "X-Internal-Token: <INTERNAL_API_KEY>"
```

Para probar solo el PDF:

```bash
python -c "from pathlib import Path; from app.pdf import generate_ticket_pdf, new_code; generate_ticket_pdf(Path('prueba.pdf'), code=new_code(), event_name='Concierto X', event_date='05/12/2026 21:00', venue='Estadio', sector_name='VIP')"
```
