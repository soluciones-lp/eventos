# Contrato de `auth` (grupo 2)

> Antes de leer esto, lee [00-acuerdos-globales.md](00-acuerdos-globales.md).
> `auth` **no llama a ningún servicio** y nadie lo llama para validar tokens: cada servicio valida el JWT por su cuenta.

## Objeto `User`

```json
{
  "userId": "b7e1c2d3-...",
  "name": "Ana Pérez",
  "email": "ana@correo.com",
  "role": "cliente",
  "createdAt": "2026-11-17T15:00:00Z"
}
```

**Nunca** se devuelve la contraseña ni su hash.

---

## POST `/auth/register` (pública)

```json
{ "name": "Ana Pérez", "email": "ana@correo.com", "password": "secreta123", "role": "cliente" }
```

**Reglas:**
- `role` es opcional y vale `"cliente"` si no se envía. Para la demo de clase también se acepta `"organizador"` o `"portero"` *(pregunta abierta)*.
- La contraseña debe tener al menos 8 caracteres y se guarda cifrada con **bcrypt**.
- El correo se guarda en minúsculas y no puede repetirse.

| Código | Cuerpo |
|---|---|
| `201` | `{ "user": User, "token": "<jwt>" }`. El usuario queda con la sesión iniciada |
| `400` | `VALIDATION_ERROR` |
| `409` | `EMAIL_TAKEN` → "El correo ya está registrado" |

## POST `/auth/login` (pública)

```json
{ "email": "ana@correo.com", "password": "secreta123" }
```

| Código | Cuerpo |
|---|---|
| `200` | `{ "user": User, "token": "<jwt>" }` |
| `400` | `VALIDATION_ERROR` |
| `401` | `INVALID_CREDENTIALS` → "Correo o contraseña incorrectos" |

Se usa **el mismo mensaje** cuando el correo no existe y cuando la contraseña es incorrecta. Así nadie puede averiguar qué correos están registrados.

## GET `/auth/me` (requiere JWT)

| Código | Cuerpo |
|---|---|
| `200` | `User` |
| `401` | `UNAUTHORIZED` |

## Contenido del JWT emitido

Tal como se define en los acuerdos globales, sección 3: `sub`, `name`, `email`, `role`, `iat` y `exp` (24 h), firmado con HS256.
