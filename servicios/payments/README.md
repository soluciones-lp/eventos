# payments: EntradasYa v1

| | |
|---|---|
| **Grupo** | 5 |
| **Tecnología** | Go 1.22+ (`net/http` de la biblioteca estándar + pgx) |
| **Puerto** | 3004 (**interno**: Nginx no lo publica) |
| **Base de datos** | `payments_db` (usuario `payments_user`) |
| **Contrato** | [contratos/payments.md](../../contratos/payments.md) y [acuerdos globales](../../contratos/00-acuerdos-globales.md) |

Simula una pasarela de pago. **No se usa dinero real.** Solo `orders` lo llama.

## Lo que ya está hecho en este esqueleto

- [x] La configuración se lee de variables de entorno (`config.go`). En desarrollo también se lee `.env`.
- [x] Logs estructurados con `slog`, que incluyen fecha, nivel, servicio y `requestId`.
- [x] `GET /health`, que revisa la conexión a PostgreSQL.
- [x] Formato de error, `requireInternal`, `decodeJSON`, captura de panics y `X-Request-Id` (`httpx.go`).
- [x] Structs de la petición y la respuesta del contrato (`main.go`).
- [x] Rutas implementadas. 17 pruebas pasadas contra PostgreSQL 18, incluidos 5 cobros simultáneos de la misma orden (1 solo pago). Revisado que el log y la base no guardan el número completo ni el CVV.
- [x] Tabla sugerida en `sql/schema.sql`.

## Lo que te falta

- [x] `POST /payments`: validar, aplicar la regla fija, guardar y responder.
- [x] Opcional: `GET /payments/{orderId}`.
- [x] Probar que **dos llamadas con el mismo `orderId` devuelven el mismo `paymentId`**.
- [ ] El pipeline de despliegue y la bitácora.

## ⚠️ Advertencias del contrato

1. **Un pago rechazado responde `200`**, no 4xx. El resultado va en `"status": "rejected"` con `"reason": "CARD_DECLINED"`. El código 400 queda solo para datos inválidos.
2. **Nunca se cobra dos veces la misma orden.** `order_id` es `UNIQUE`. Si llega repetida, devuelve la transacción original.
3. **La regla fija:** una tarjeta terminada en `0000` se rechaza; cualquier otra se aprueba.
4. **Nunca guardes ni escribas en el log el número completo de la tarjeta ni el CVV.** Solo `card_last4`.
5. **Es interno.** Toda ruta, excepto `/health`, exige `X-Internal-Token`.
6. **Responde rápido.** `orders` espera como máximo 5 s, y si no respondes reintenta **una vez** con el mismo `orderId`. Por eso la regla 2 es obligatoria.

## Variables de entorno

| Variable | Ejemplo | Descripción |
|---|---|---|
| `PORT` | `3004` | Puerto HTTP |
| `LOG_LEVEL` | `info` | Nivel de log |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | PostgreSQL |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | `payments_db` / `payments_user` / … | Base propia |
| `INTERNAL_API_KEY` | … | Token interno compartido |

## Cómo ejecutarlo

**Requisitos:** Go 1.22 o superior, y PostgreSQL con `payments_db` creada (ver [infra/postgres/init.sql](../../infra/postgres/init.sql)).

```bash
cp .env.example .env
go mod tidy                     # descarga las dependencias y genera go.sum (solo la primera vez)
psql -h localhost -U payments_user -d payments_db -f sql/schema.sql
go run .
# Para producción: go build -o payments . && ./payments
```

## Cómo probarlo

```bash
curl http://localhost:3004/health

# Aprobado
curl -X POST http://localhost:3004/payments -H "X-Internal-Token: <INTERNAL_API_KEY>" -H "Content-Type: application/json" \
  -d '{"orderId":"11111111-1111-1111-1111-111111111111","amount":600.00,"currency":"BOB","card":{"number":"4111111111111111","holder":"ANA","expiry":"12/28","cvv":"123"}}'

# Rechazado (tarjeta terminada en 0000)
curl -X POST http://localhost:3004/payments -H "X-Internal-Token: <INTERNAL_API_KEY>" -H "Content-Type: application/json" \
  -d '{"orderId":"22222222-2222-2222-2222-222222222222","amount":600.00,"currency":"BOB","card":{"number":"4111111111110000","holder":"ANA","expiry":"12/28","cvv":"123"}}'
```

Repite la primera llamada: debe devolver **el mismo `paymentId`**.
