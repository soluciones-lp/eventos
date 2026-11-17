# Bitácora: orders (grupo 4)

Node.js + Express. Ver también [general.md](general.md).

## Desarrollo local (Windows)

### ORD-01 · Cambio de tecnología: .NET 8 → Node.js
- **Fecha:** 17/11/2026 · **Tipo:** versiones
- **Situación:** el README del curso sugiere .NET 8 (o Java Spring Boot) para orders.
- **Decisión:** se usa Node.js 20+ con Express, porque consume menos recursos en el servidor.
- **Pendiente:** ⚠️ **confirmar el cambio con el docente.**

### ORD-02 · `pg` devuelve los montos como texto
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** las columnas `NUMERIC(10,2)` llegan como `"600.00"` (texto), no como número.
- **Causa:** `pg` no convierte `NUMERIC` a número de JavaScript, para no perder precisión.
- **Solución:** convertir con `Number(...)` al armar la respuesta (`num()` en `src/index.js`). Los totales se calculan en centavos para evitar errores de redondeo.

### ORD-03 · Un reintento después de un error quedaba bloqueado para siempre
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma (en el diseño):** si una compra fallaba con `503` y el cliente reintentaba con la misma `Idempotency-Key`, orders devolvía otra vez el mismo `503` en lugar de intentar de nuevo.
- **Solución:** cuando una orden termina rechazada, se borra su clave (`idempotency_key = NULL`) y se guarda el motivo en las columnas nuevas `error_code` y `error_details`. Un doble clic mientras la compra sigue en curso espera el resultado y recibe la misma respuesta. Un reintento posterior cuenta como una compra nueva.
- **Cambio de esquema:** se agregaron `error_code TEXT` y `error_details JSONB` a `orders` (`sql/schema.sql`).

### ORD-04 · Cómo probar las fallas sin apagar los servicios de los compañeros
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Situación:** para probar "payments caído", habría que apagar payments, que puede estar en uso.
- **Técnica:** abrir una copia extra de orders en otro puerto que apunte a una dirección donde no hay nada:
  ```powershell
  $env:PORT = "3033"; $env:PAYMENTS_URL = "http://127.0.0.1:3999"; npm start
  ```
  `dotenv` no reemplaza las variables que ya están definidas, así que la copia usa esos valores y el resto del `.env`.
- **Resultados:** payments caído → `503` en 73 ms y cupos devueltos. events caído → `503`. tickets caído → `201` pagada sin entradas, que se recuperan al abrir el detalle. notifications caído → `201` con `emailSent: false` (criterio de aceptación 3).

## Despliegue (servidor Ubuntu)

_Pendiente._
