# Contrato de `payments` (grupo 5)

> Antes de leer esto, lee [00-acuerdos-globales.md](00-acuerdos-globales.md).
> Es un **servicio interno**: solo `orders` lo llama, y Nginx no lo publica.
> Simula una pasarela de pago. **No se usa dinero real.**

## POST `/payments` (requiere `X-Internal-Token`)

```json
{
  "orderId": "o1...",
  "amount": 600.00,
  "currency": "BOB",
  "card": {
    "number": "4111111111111111",
    "holder": "ANA PEREZ",
    "expiry": "12/28",
    "cvv": "123"
  }
}
```

**200: el pago se procesó, aprobado o rechazado.** Un rechazo **no** es un error HTTP: el servicio funcionó bien y la respuesta fue "no".

```json
{
  "paymentId": "p1...",
  "orderId": "o1...",
  "status": "approved",
  "reason": null,
  "amount": 600.00,
  "currency": "BOB",
  "cardLast4": "1111",
  "createdAt": "2026-11-17T15:30:02Z"
}
```

Un pago rechazado devuelve lo mismo, pero con `"status": "rejected"` y `"reason": "CARD_DECLINED"`.

| Código | `error` |
|---|---|
| 400 | `VALIDATION_ERROR`: monto menor o igual a 0, tarjeta sin 16 dígitos, `orderId` vacío |
| 401 | `UNAUTHORIZED`: falta `X-Internal-Token` o es incorrecto |

## GET `/payments/{orderId}` (requiere `X-Internal-Token`, opcional)

Sirve para consultar el resultado del pago de una orden.

```
200 → el mismo objeto de arriba
404 → PAYMENT_NOT_FOUND
```

---

## ⚠️ Reglas críticas

1. **La regla fija:** una tarjeta terminada en `0000` se rechaza; cualquier otra se aprueba.
2. **Nunca se cobra dos veces la misma orden.** La columna `order_id` tiene restricción `UNIQUE`. Si llega un `orderId` que ya existe, devuelve la transacción original con `200` y no crea otra.
3. **Nunca se guarda el número completo de la tarjeta ni el CVV.** Solo los últimos 4 dígitos. Tampoco se escriben en los logs.
4. Cada transacción se registra con monto, fecha y resultado.
