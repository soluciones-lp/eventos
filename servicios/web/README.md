# web: EntradasYa v1

| | |
|---|---|
| **Grupo** | 1 |
| **Tecnología** | React 18 + Vite 5 + React Router 6 |
| **Puerto en desarrollo** | 5173 |
| **En el servidor** | Archivos estáticos servidos por Nginx desde `/var/www/entradasya` |
| **Datos que guarda** | Ninguno. Solo el JWT en `localStorage` |
| **Contratos** | Las rutas públicas de **todos** los servicios: [contratos/](../../contratos/) |

Es la interfaz única para los tres tipos de usuario.

## Pantallas

| Rol | Ruta | Pantalla | Servicios que usa |
|---|---|---|---|
| Todos | `/` | Cartelera | events |
| Todos | `/eventos/:id` | Detalle y compra | events, orders |
| Todos | `/login`, `/registro` | Sesión | auth |
| Cliente | `/mis-compras`, `/mis-compras/:id` | Historial y detalle de compras, con descarga de entradas | orders, tickets |
| Cliente | `/mis-entradas` | Entradas con descarga del PDF. **El correo de confirmación enlaza aquí** | tickets |
| Organizador | `/organizador` | Mis eventos: publicar y cancelar | events |
| Organizador | `/organizador/eventos/nuevo`, `.../:id/editar` | Crear y editar eventos | events |
| Organizador | `/organizador/eventos/:id/ventas` | Ventas, recaudación e ingresos | events, orders, checkin |
| Portero | `/porteria` | Escanear con la cámara o escribir el código. Muestra el resultado en verde o rojo, y el contador de ingresos | events, checkin |

## Modo simulado (`VITE_USE_MOCKS=true`)

Mientras los otros grupos terminan sus servicios, la web trae una **API simulada** ([src/api/mock.js](src/api/mock.js)) que responde lo mismo que dicen los contratos: los mismos JSON y los mismos códigos de error. Funciona sin ningún servicio en ejecución.

- Cuentas de prueba (contraseña `demo1234`): `cliente@demo.com`, `organizador@demo.com` y `portero@demo.com`.
- **Agotado:** el sector VIP del "Festival de Rock Andino" tiene solo 2 cupos.
- **Pago rechazado:** usa una tarjeta terminada en `0000`.
- **Segundo escaneo rechazado:** compra como cliente, copia el código de la entrada, entra como portero y escanéalo dos veces.
- El botón "Reiniciar datos" de la franja amarilla vuelve todo al estado inicial.

Cuando los servicios estén listos, cambia a `VITE_USE_MOCKS=false`. No hay que tocar nada más del código.

## Cómo ejecutarlo

**Requisitos:** Node.js 20 o superior.

```bash
cp .env.example .env       # VITE_USE_MOCKS=true para empezar
npm install
npm run dev                # http://localhost:5173
```

Con `VITE_USE_MOCKS=false`, el servidor de Vite hace de Nginx en desarrollo: reenvía `/api/<servicio>` al puerto de cada servicio (ver [vite.config.js](vite.config.js)). Si los servicios corren en otra máquina, cambia `DEV_SERVICES_HOST`.

## Despliegue en el servidor Ubuntu

```bash
VITE_USE_MOCKS=false npm run build      # genera dist/
sudo mkdir -p /var/www/entradasya
sudo cp -r dist/* /var/www/entradasya/
```

Nginx sirve esos archivos y reenvía `/api/...` a los servicios. Ver [infra/nginx/entradasya.conf](../../infra/nginx/entradasya.conf). La regla `try_files ... /index.html` es necesaria para que rutas como `/mis-entradas` funcionen al recargar la página.

⚠️ Las variables `VITE_*` se fijan **en el momento del build**. Si cambias `.env`, tienes que volver a ejecutar `npm run build`.

## Cómo está organizado

```
src/
  api/client.js     ← única puerta a los servicios: JWT, timeout, errores { error, message }
  api/index.js      ← una función por cada ruta pública de los contratos
  api/mock.js       ← API simulada (solo con VITE_USE_MOCKS=true)
  auth/             ← sesión: lee el JWT y expone user = { sub, name, email, role }
  components/       ← Layout, RequireRole, lector de QR, piezas de interfaz
  pages/            ← una carpeta por rol
  utils/format.js   ← Bs 600,00 y fechas en hora de Bolivia
```

## Decisiones que salen de los contratos

1. **Los errores se deciden por `err.error`** (`SOLD_OUT`, `PAYMENT_REJECTED`…), nunca por el texto. Lo que se muestra al usuario es `err.message`, que viene en español desde cada servicio.
2. **`Idempotency-Key` en la compra:** se genera una clave por intento. Si hay doble clic o un corte de red, `orders` no cobra dos veces. Después de `SOLD_OUT` o de un pago rechazado se genera una clave nueva.
3. **Descarga del PDF con `fetch` y un Blob,** porque un `<a href>` no envía el token.
4. **El portero recibe `200` también cuando se rechaza un ingreso.** El color depende de `result` (`allowed` o `rejected`), no del código HTTP. Si `checkin` responde un error (503), se muestra el error y **no** se deja pasar.
5. **Si cualquier servicio responde `401`, se cierra la sesión** (token vencido).
6. **`RequireRole` es solo comodidad visual.** La seguridad real la aplica cada servicio validando el JWT.
7. `crypto.randomUUID` no existe en `http://<ip>` (sin https), así que hay una alternativa en `utils/uuid.js`.

## Pendiente

- [ ] Probar contra los servicios reales a medida que cada grupo los termine (`VITE_USE_MOCKS=false`).
- [ ] La cámara del portero solo funciona en `https` o en `localhost`. En el servidor por `http://<ip>` queda la opción de escribir el código. Evaluar si se configura https.
- [ ] El pipeline de despliegue: build y copia a `/var/www/entradasya` en cada cambio de la rama principal (criterio de aceptación 4).
- [ ] La bitácora de problemas.
