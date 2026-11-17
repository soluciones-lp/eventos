# Bitácora: events (grupo 3)

Python + FastAPI. Ver también [general.md](general.md).

## Desarrollo local (Windows)

### EVT-01 · `psycopg-binary==3.2.3` no se instala con Python 3.14
- **Fecha:** 17/11/2026 · **Tipo:** versiones
- **Síntoma:**
  ```
  ERROR: Could not find a version that satisfies the requirement psycopg-binary==3.2.3
  (from versions: 3.2.10, 3.2.11, 3.2.12, 3.2.13, 3.3.0, ...)
  ```
- **Causa:** `psycopg-binary` 3.2.3 no tiene paquete compilado para Python 3.14. El primero que lo trae es el 3.2.10.
- **Solución:** en `requirements.txt`, `psycopg[binary,pool]==3.2.13`. Funciona en Python 3.10 a 3.14, así que sirve tanto en Windows (3.14) como en Ubuntu 24.04 (3.12). El mismo cambio se hizo en `tickets`.
- **Para no repetirlo:** al fijar una versión, revisar que tenga paquete para la versión de Python de **todos** los equipos y del servidor.

### EVT-02 · FastAPI responde los errores con un formato distinto al del contrato
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** por defecto, FastAPI responde `422` con `{"detail": [...]}`, y el contrato pide `400` con `{"error": "VALIDATION_ERROR", "message": ...}`.
- **Solución:** manejadores propios en `app/errors.py` para `RequestValidationError` y `HTTPException`.

### EVT-03 · `GET /events/mine` respondía como si `mine` fuera un id (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Riesgo:** si `/events/{event_id}` se declara antes que `/events/mine`, FastAPI intenta convertir `"mine"` en UUID y responde 400.
- **Medida tomada:** `/events/mine` se declara primero en `app/main.py`, con un comentario de aviso.

### EVT-04 · Prueba de sobreventa
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Prueba:** 10 reservas simultáneas de 1 entrada cuando quedaba 1 cupo.
- **Resultado:** 1 respondió `200` y 9 respondieron `409 SOLD_OUT`. La reserva usa `UPDATE ... SET available = available - n WHERE available >= n`, que es atómico.

## Despliegue (servidor Ubuntu)

_Pendiente. Ojo: crear el `.venv` en el servidor, no copiarlo desde Windows: tiene rutas y binarios de Windows._
