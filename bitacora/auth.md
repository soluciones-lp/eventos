# Bitácora: auth (grupo 2)

Node.js + Express. Ver también [general.md](general.md) (G-02 PostgreSQL, G-04 puerto ocupado).

## Desarrollo local (Windows)

### AUTH-01 · El servicio no arranca: puerto 3001 ocupado
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** `Error: listen EADDRINUSE: address already in use :::3001`
- **Causa y solución:** ver [G-04](general.md#g-04--eaddrinuse-address-already-in-use-3001). Quedaba una copia de auth corriendo de unas pruebas anteriores.

### AUTH-02 · bcrypt ignora lo que pasa de 72 bytes (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Riesgo:** bcrypt solo usa los primeros 72 bytes de la contraseña. Dos contraseñas largas que empiezan igual darían el mismo hash.
- **Medida tomada:** el registro rechaza contraseñas de más de 72 caracteres con `400 VALIDATION_ERROR`.

### AUTH-03 · Cómo comprobar que la contraseña no se guarda en texto plano
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Comprobación:** `SELECT email, left(password_hash, 7) FROM users;` devuelve `$2a$10$…`, que es el formato de bcrypt con costo 10.

## Despliegue (servidor Ubuntu)

_Pendiente._
