# Arquitectura de EntradasYa v1

> Describe la versión 1, instalada en un servidor Ubuntu. La comunicación entre los servicios sigue igual; lo que cambió es dónde corren. Para el despliegue actual, ver [docs/kubernetes.md](docs/kubernetes.md).

Cómo se conectan Nginx, los 7 servicios y sus bases de datos, qué pasa en una compra y cómo comprobar que Nginx funciona.

> Los diagramas usan [Mermaid](https://mermaid.js.org/). GitHub los dibuja automáticamente. En VS Code, instala la extensión "Markdown Preview Mermaid Support" para verlos en la vista previa.

## Dos roles que se confunden

| | Nginx | orders |
|---|---|---|
| **Qué es** | La **puerta**: un proxy inverso en el puerto 80 | El servicio que **coordina la compra** |
| **Qué hace** | Entrega la web y reenvía cada `/api/<servicio>/...` al puerto de ese servicio, quitándole el `/api`. Bloquea las rutas internas | Llama a events, payments, tickets y notifications, en ese orden |
| **Quién le habla** | El navegador, y nadie más | La web, a través de Nginx |
| **Decide algo del negocio** | No | Sí: precio, estados, qué hacer si algo falla |

Las llamadas entre servicios **no pasan por Nginx**: van directo de un servicio a otro, con el header `X-Internal-Token`.

## Quién habla con quién

```mermaid
flowchart LR
    nav["Navegador<br/>cliente · organizador · portero"]

    subgraph puerta["Nginx :80 (única puerta)"]
        nginx["quita /api y reparte<br/>bloquea las rutas internas → 404"]
    end

    web[("Web React<br/>/var/www/entradasya")]

    subgraph publicos["Servicios públicos (a través de Nginx)"]
        auth["auth :3001"]
        events["events :3002"]
        orders["orders :3003<br/>coordina la compra"]
        tickets["tickets :3005"]
        checkin["checkin :3007"]
    end

    subgraph internos["Solo internos (Nginx no los publica)"]
        payments["payments :3004"]
        notifications["notifications :3006"]
    end

    mailpit["Mailpit<br/>SMTP :1025 · bandeja :8025"]

    nav -- "HTTP :80" --> nginx
    nginx -- "/ , /mis-entradas" --> web
    nginx -- "/api/auth" --> auth
    nginx -- "/api/events" --> events
    nginx -- "/api/orders" --> orders
    nginx -- "/api/tickets" --> tickets
    nginx -- "/api/checkin" --> checkin

    orders -. "1 · reserva / libera" .-> events
    orders -. "2 · cobra" .-> payments
    orders -. "3 · emite entradas" .-> tickets
    orders -. "4 · avisa" .-> notifications
    checkin -. "valida el código" .-> tickets
    notifications -. "SMTP" .-> mailpit

    auth --- authdb[("auth_db")]
    events --- eventsdb[("events_db")]
    orders --- ordersdb[("orders_db")]
    payments --- paymentsdb[("payments_db")]
    tickets --- ticketsdb[("tickets_db<br/>+ PDF en disco")]
    checkin --- checkindb[("checkin_db")]
```

- **Flecha continua:** petición del navegador, siempre a través de Nginx.
- **Flecha punteada:** llamada interna entre servicios, con `X-Internal-Token`. No pasa por Nginx.
- **Números 1 a 4:** el orden en que orders llama a los demás durante una compra.
- **Cada servicio con base de datos tiene la suya, y nunca lee la de otro.** notifications no tiene base.

## Qué pasa cuando alguien compra

El navegador hace **una sola** petición: `POST /api/orders`. Nginx se la entrega a orders, y desde ahí orders conversa con los demás.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente (navegador)
    participant N as Nginx :80
    participant O as orders
    participant E as events
    participant P as payments
    participant T as tickets
    participant M as notifications

    C->>N: POST /api/orders (Idempotency-Key)
    N->>O: POST /orders
    O->>O: guarda la orden "pending" con su orderId
    O->>E: reserve { orderId, quantity }
    E-->>O: 200 unitPrice, remaining
    O->>P: cobrar { orderId, amount, card }
    P-->>O: 200 approved, cardLast4
    O->>O: orden "paid"
    O->>T: batch { orderId, quantity }
    T-->>O: 201 entradas EY-XXXXXXXX + PDF
    O->>M: order-confirmation
    M-->>O: 202 enviado a Mailpit
    O-->>N: 201 Order
    N-->>C: 201 Order (compra completa)
```

### Si un paso falla

| Paso | Falla | Qué hace orders | Respuesta |
|---|---|---|---|
| Reservar (events) | No hay cupo | Marca la orden como rechazada | `409 SOLD_OUT` "Agotado" |
| Reservar (events) | events no responde | Libera la reserva por si llegó a hacerse | `503` |
| Cobrar (payments) | Tarjeta terminada en `0000` | Devuelve los cupos | `402 PAYMENT_REJECTED` |
| Cobrar (payments) | payments no responde | Reintenta **una** vez con el mismo `orderId`; si falla, devuelve los cupos | `503` |
| Emitir (tickets) | tickets no responde | La orden queda pagada; las entradas se piden de nuevo al abrir la compra | `201` |
| Avisar (notifications) | notifications no responde | Nada: la compra es válida | `201` con `emailSent: false` |

Un doble clic con la misma `Idempotency-Key` devuelve la misma orden: no se crea otra ni se cobra dos veces.

## El ingreso al evento

```mermaid
sequenceDiagram
    actor P as Portero (navegador)
    participant N as Nginx :80
    participant K as checkin
    participant T as tickets

    P->>N: POST /api/checkin/scan { code, eventId }
    N->>K: POST /checkin/scan
    K->>T: GET /tickets/validate?code=...
    T-->>K: 200 { ticketId, eventId, status }
    K->>K: INSERT del ingreso (UNIQUE por entrada)
    K-->>P: 200 "Ingreso permitido"
    Note over P,K: Segundo escaneo del mismo código:<br/>el INSERT no entra → "Entrada ya utilizada"
    Note over K,T: Si tickets no responde → 503 y NO pasa nadie
```

## Rutas de Nginx

Configuración: [infra/nginx/entradasya.conf](infra/nginx/entradasya.conf).

| Ruta que pide el navegador | Va a | Notas |
|---|---|---|
| `/`, `/mis-entradas`, cualquier ruta de la web | Archivos de `/var/www/entradasya` | Si el archivo no existe, devuelve `index.html` para que funcione recargar la página |
| `/api/auth/...` | auth `127.0.0.1:3001/auth/...` | |
| `/api/events/...` | events `127.0.0.1:3002/events/...` | Excepto `reserve` y `release` → 404 |
| `/api/orders/...` | orders `127.0.0.1:3003/orders/...` | |
| `/api/tickets/...` | tickets `127.0.0.1:3005/tickets/...` | Excepto `batch` y `validate` → 404 |
| `/api/checkin/...` | checkin `127.0.0.1:3007/checkin/...` | |
| Cualquier otra `/api/...` (incluye payments y notifications) | Nadie | 404 `{"error":"NOT_FOUND"}` |

Nginx también asigna a cada petición un `X-Request-Id`, y el mismo id aparece en el log del servicio que la atendió. Así se sigue una petición de punta a punta.

## Cómo saber que Nginx funciona

Comprobado en Ubuntu 26.04 (WSL) el 17/11/2026, con peticiones reales a `http://127.0.0.1`:

| Petición | Respuesta | Qué demuestra |
|---|---|---|
| `GET /` | ✅ 200 | Entrega la web compilada |
| `GET /mis-entradas` | ✅ 200 | Recargar una ruta de React devuelve `index.html`, no 404 |
| `GET /api/events` | ✅ 200 | Reenvía a events y devuelve la cartelera |
| `GET /api/auth/me` (sin sesión) | ✅ 401 | Llega a auth, que pide iniciar sesión. Igual con orders, tickets y checkin |
| `POST /api/events/.../reserve` | 🚫 404 | La reserva es interna: solo orders puede llamarla |
| `GET /api/tickets/validate` | 🚫 404 | La validación es interna: solo checkin puede llamarla |
| `GET /api/payments` | 🚫 404 | payments no se publica |
| `GET /api/notifications/...` | 🚫 404 | notifications no se publica |

### Comprobarlo tú mismo (dentro de Ubuntu)

```bash
# ¿Nginx está activo y la configuración es válida?
systemctl status nginx
sudo nginx -t

# Una ruta pública y una bloqueada
curl -i http://127.0.0.1/api/events
curl -i http://127.0.0.1/api/payments        # debe responder 404

# Ver en vivo cada petición que entra por la puerta
sudo tail -f /var/log/nginx/access.log

# El reparto de rutas
cat /etc/nginx/sites-available/entradasya
```

## Puertos

| Puerto | Qué | ¿Se publica? |
|---|---|---|
| 80 | Nginx | Sí: es la única entrada |
| 3001 | auth | A través de Nginx |
| 3002 | events | A través de Nginx (sin `reserve`/`release`) |
| 3003 | orders | A través de Nginx |
| 3004 | payments | No |
| 3005 | tickets | A través de Nginx (sin `batch`/`validate`) |
| 3006 | notifications | No |
| 3007 | checkin | A través de Nginx |
| 5432 | PostgreSQL | No |
| 1025 / 8025 | Mailpit (SMTP / bandeja web) | Solo la bandeja, para revisar los correos de prueba |

Más detalles: [contratos/00-acuerdos-globales.md](contratos/00-acuerdos-globales.md) (reglas comunes) y [infra/ubuntu/README.md](infra/ubuntu/README.md) (instalación de la versión 1).
