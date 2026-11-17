# Bitácora: web (grupo 1)

React 18 + Vite 5. Ver también [general.md](general.md).

## Desarrollo local (Windows)

### WEB-01 · npm avisa que bloqueó el script de instalación de esbuild
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** `npm install` termina con un aviso de que el `postinstall` de `esbuild` fue bloqueado por `allowScripts`.
- **Causa:** npm 11 no ejecuta por defecto los scripts de instalación de las dependencias.
- **Resultado:** `npm run build` y `npm run dev` funcionan igual, porque el paquete de esbuild para Windows ya trae su binario. No se hizo nada.
- **Para revisar en el servidor:** si en Ubuntu `npm run build` falla con un error de esbuild, permitir su script (`npm install --allow-scripts=esbuild`) o usar una versión de npm que lo ejecute.

### WEB-02 · Aviso de Vite: un archivo JavaScript de más de 500 kB
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** `npm run build` avisa `Some chunks are larger than 500 kB after minification`.
- **Causa:** la librería del lector de QR (`html5-qrcode`) se incluía en el archivo principal, y la descargaban todos los usuarios aunque no fueran porteros.
- **Solución:** cargar el lector solo cuando el portero abre la cámara (`React.lazy` en `pages/portero/Gate.jsx`). El archivo principal bajó a 202 kB, y el lector (335 kB) se descarga aparte.

### WEB-03 · El código simulado se incluía en la versión de producción
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** con `VITE_USE_MOCKS=false`, el build seguía incluyendo `mock.js` y sus usuarios de prueba.
- **Solución:** importar `mock.js` dinámicamente dentro de `api/client.js`. Ahora solo se descarga en modo simulado.

### WEB-04 · Después de "Agotado" desaparecía el mensaje de error
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** al comprar en un sector agotado, el mensaje "Agotado" aparecía y desaparecía enseguida.
- **Causa:** al recargar el evento para mostrar los cupos actualizados, la pantalla mostraba "Cargando…" y se borraba el formulario de compra junto con su mensaje.
- **Solución:** mostrar "Cargando…" solo la primera vez, cuando todavía no hay datos del evento.

### WEB-05 · El modo simulado era "todo o nada"
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** no se podía probar un servicio real (por ejemplo, auth) mientras los demás seguían simulados.
- **Solución:** nueva variable `VITE_REAL_SERVICES=auth,events,...`. Los servicios de la lista se llaman de verdad, y el resto sigue simulado. La franja amarilla indica "Modo mixto".
- **Limitación conocida:** una compra simulada no conoce los eventos reales. Mezclar `events` real con `orders` simulado responde "El evento no existe".

### WEB-06 · `crypto.randomUUID` no existe al entrar por `http://<ip>` (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Riesgo:** el navegador solo ofrece `crypto.randomUUID` en `https` o en `localhost`. En el servidor, entrando por `http://<ip>`, la compra fallaría al generar la `Idempotency-Key`.
- **Medida tomada:** `utils/uuid.js` genera el UUID con `crypto.getRandomValues` cuando `randomUUID` no existe.

### WEB-07 · Horas en formato de 12 horas en la web y de 24 horas en el PDF
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** la web mostraba "9:00 p. m.", mientras que el PDF de la entrada mostraba "21:00" y el correo "9:00 p. m.".
- **Causa:** `toLocaleString('es-BO')` usa 12 horas por defecto.
- **Solución:** agregar `hourCycle: 'h23'` en `utils/format.js` y en las plantillas del correo. Ahora la web, el correo y el PDF muestran 21:00.

## Pendiente
- La cámara del portero solo funciona en `https` o en `localhost`. En el servidor por `http://<ip>`, el portero tendrá que escribir el código a mano, salvo que se configure https.

## Despliegue (servidor Ubuntu)

_Pendiente._
