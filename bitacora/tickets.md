# Bitácora: tickets (grupo 6)

Python + FastAPI + reportlab + qrcode. Ver también [general.md](general.md).

## Desarrollo local (Windows)

### TKT-01 · `psycopg-binary==3.2.3` no se instala con Python 3.14
- **Fecha:** 17/11/2026 · **Tipo:** versiones
- **Solución:** igual que en events, se subió a `psycopg[binary,pool]==3.2.13`. Ver [EVT-01](events.md).

### TKT-02 · `pillow` no está fijado en `requirements.txt`
- **Fecha:** 17/11/2026 · **Tipo:** versiones
- **Situación:** `qrcode[pil]==8.0` instala `pillow` sin indicar versión, y llegó la **13.0.0**. En el servidor puede llegar otra versión.
- **Propuesta:** congelar las versiones probadas. Ver [G-09](general.md#g-09--las-versiones-instaladas-no-son-las-declaradas).

### TKT-03 · El PDF mostraba la hora en UTC (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Riesgo:** la fecha del evento se guarda en UTC. Un evento a las 21:00 en Bolivia es a la 01:00 del día siguiente en UTC, y así habría salido en el PDF.
- **Medida tomada:** el PDF convierte a UTC-4 (Bolivia no tiene horario de verano) y muestra "11/12/2026 21:00 (hora de Bolivia)".

### TKT-04 · Dos emisiones simultáneas de la misma orden podían duplicar entradas (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Riesgo:** "buscar si ya hay entradas y, si no hay, crearlas" falla si dos llamadas llegan al mismo tiempo: las dos ven que no hay y las dos crean.
- **Medida tomada:** `pg_advisory_xact_lock(hashtext(orderId))` dentro de la transacción. Prueba: 5 emisiones simultáneas de la misma orden produjeron 1 sola tanda.

### TKT-05 · Si se borra la carpeta `storage/`, los PDF se recuperan
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Prueba:** se borró un PDF a mano y se descargó otra vez: el servicio lo regeneró a partir de los datos de la base.

## Despliegue (servidor Ubuntu)

_Pendiente. Definir `TICKETS_STORAGE_DIR` (por ejemplo, `/var/lib/entradasya/tickets`) con permisos de escritura para el usuario que ejecute el servicio. `/health` responde `storage: fail` si no puede escribir._
