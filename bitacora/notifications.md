# Bitácora: notifications (grupo 7)

Node.js + nodemailer + Mailpit. Ver también [general.md](general.md) (G-07 descarga de Mailpit).

## Desarrollo local (Windows)

### NOT-01 · Mailpit es necesario para que el servicio esté sano
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** sin Mailpit abierto, `/health` responde `503` con `{"checks": {"smtp": "fail"}}`.
- **Solución:** abrir Mailpit **antes** que notifications: `C:\mailpit\mailpit.exe` (ver [G-07](general.md)). La bandeja se ve en http://localhost:8025.

### NOT-02 · `SMTP_HOST=127.0.0.1` en lugar de `localhost` (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Medida tomada:** ver [G-06](general.md). En la prueba, Mailpit 1.34.0 escuchaba en IPv4 y en IPv6, pero con `127.0.0.1` funciona igual aunque no lo haga.

### NOT-03 · Un cuerpo demasiado grande respondía `500` en lugar de `400`
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** una petición de más de 32 kB terminaba en `500 INTERNAL_ERROR`.
- **Causa:** Express lanza un error de tipo `entity.too.large`, que el manejador de errores no reconocía.
- **Solución:** en `src/http.js`, convertir `entity.too.large` en `400 VALIDATION_ERROR`.

### NOT-04 · Hora del correo en formato de 12 horas
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** una prueba falló porque el correo decía "9:00 p. m." y el PDF de la entrada "21:00".
- **Solución:** `hourCycle: 'h23'` en `src/templates.js` (ver [WEB-07](web.md)).

### NOT-05 · Prueba con Mailpit caído
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Prueba:** una copia del servicio con `SMTP_PORT=1`, donde no hay nada escuchando.
- **Resultado:** `502 SMTP_ERROR` en 23 ms. orders no se queda esperando y la compra se completa igual.

## Despliegue (servidor Ubuntu)

_Pendiente. En el servidor, `WEB_URL` debe ser la dirección pública de la web (por ejemplo, `http://<ip-del-servidor>`). Si no, el botón del correo apunta a `localhost`._
