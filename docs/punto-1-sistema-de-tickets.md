# Punto 1. Sistema de tickets

**Qué se pidió:** crear el sistema de tickets.

**Resultado:** EntradasYa, una plataforma para vender entradas de eventos. Un organizador publica un evento, un cliente compra entradas y recibe un PDF con un código QR, y un portero valida ese código en la puerta. Cada entrada sirve una sola vez.

## Los 8 servicios

| Servicio | Qué hace | Tecnología | Puerto interno |
|---|---|---|---|
| [web](https://github.com/soluciones-lp/entradasya-web) | Las pantallas de los tres usuarios y la puerta de entrada al sistema | React + Nginx | 80 |
| [auth](https://github.com/soluciones-lp/entradasya-auth) | Registro, inicio de sesión y roles | Node.js | 3001 |
| [events](https://github.com/soluciones-lp/entradasya-events) | Eventos, sectores, precios y cupos | Python | 3002 |
| [orders](https://github.com/soluciones-lp/entradasya-orders) | Compras; coordina a los demás servicios | Node.js | 3003 |
| [payments](https://github.com/soluciones-lp/entradasya-payments) | Pago simulado, sin dinero real | Go | 3004 |
| [tickets](https://github.com/soluciones-lp/entradasya-tickets) | Genera las entradas, el PDF y el QR | Python | 3005 |
| [notifications](https://github.com/soluciones-lp/entradasya-notifications) | Envía el correo de confirmación | Node.js | 3006 |
| [checkin](https://github.com/soluciones-lp/entradasya-checkin) | Registra los ingresos al evento | Go | 3007 |

Los apoyan dos programas: **PostgreSQL**, con una base de datos por servicio que guarda datos (seis en total), y **Mailpit**, que recibe los correos de prueba sin enviarlos de verdad.

## Cómo funciona una compra

```mermaid
sequenceDiagram
  actor Cliente
  participant orders
  participant events
  participant payments
  participant tickets
  participant notifications
  Cliente->>orders: Comprar (evento, sector, cantidad)
  orders->>events: Reservar cupos
  orders->>payments: Cobrar
  orders->>tickets: Generar entradas con QR
  orders->>notifications: Enviar correo
  orders-->>Cliente: Compra pagada
```

Todas las peticiones del cliente entran por Nginx, en el servicio `web`.

- **No hay cupo:** la compra termina con el mensaje "Agotado".
- **El pago se rechaza:** `orders` devuelve los cupos a `events`.
- **El correo falla:** la compra sigue siendo válida.

En la puerta, `checkin` pregunta a `tickets` si el código es válido y registra el ingreso. Rechaza un código inexistente, de otro evento o ya usado.

## Decisiones principales

- **Los servicios solo se comunican por HTTP con JSON.** Ninguno lee la base de datos de otro.
- **Los contratos están escritos.** [contratos/](../contratos/README.md) define las rutas y los datos que intercambian, para que cada grupo programe su parte por separado.
- **La sesión es un token (JWT).** `auth` lo emite y los demás lo validan por su cuenta.
- **`payments` y `notifications` son internos.** No se puede llegar a ellos desde fuera.

## Cómo comprobarlo

1. Levanta el sistema con [Docker Compose](../infra/docker/README.md) y abre la web.
2. Con una cuenta de organizador, crea un evento con un sector y publícalo.
3. Con una cuenta de cliente, compra una entrada. El correo aparece en http://localhost:8025.
4. Con una cuenta de portero, escribe el código de la entrada: el ingreso se permite.
5. Escribe el mismo código otra vez: se rechaza porque ya fue usado.

**Para saber más:** [requerimientos](../README.md), [arquitectura](../ARQUITECTURA.md) y [bitácora de problemas](../bitacora/README.md).
