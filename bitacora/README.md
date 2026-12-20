# Bitácora de problemas: EntradasYa v1

El README del curso (sección 8) pide que **cada grupo lleve una bitácora con los problemas de instalación, versiones o despliegue que encuentre**. Esta carpeta la reúne:

| Archivo | Contenido | Responsable |
|---|---|---|
| [general.md](general.md) | Problemas del entorno compartido: Windows, PostgreSQL, puertos, Mailpit | Todos |
| [web.md](web.md) | Frontend React + Vite | Grupo 1 |
| [auth.md](auth.md) | Grupo 2 | Grupo 2 |
| [events.md](events.md) | Grupo 3 | Grupo 3 |
| [orders.md](orders.md) | Grupo 4 | Grupo 4 |
| [payments.md](payments.md) | Grupo 5 | Grupo 5 |
| [tickets.md](tickets.md) | Grupo 6 | Grupo 6 |
| [notifications.md](notifications.md) | Grupo 7 | Grupo 7 |
| [checkin.md](checkin.md) | Grupo 8 | Grupo 8 |

Las entradas del 17/11/2026 corresponden al desarrollo local en Windows. El despliegue de la versión 1 en Ubuntu está en [general.md](general.md). El despliegue actual es en Kubernetes, y sus problemas están en [docs/kubernetes.md](../docs/kubernetes.md#problemas-que-resolvimos).

## Cómo registrar un problema

Copia esta plantilla al final del archivo que corresponda y numérala (`G-07`, `ORD-04`…):

```markdown
### XXX-00 · Título corto que describa el síntoma
- **Fecha:** dd/mm/aaaa · **Tipo:** instalación | versiones | despliegue | desarrollo
- **Síntoma:** qué se vio. Copia el mensaje de error exacto.
- **Causa:** por qué pasó.
- **Solución:** qué se hizo, con los comandos.
- **Para no repetirlo:** qué se cambió (README, script, versión fijada…).
```

Reglas:
- Copia el **mensaje de error tal cual** aparece. Sirve para buscarlo después.
- Nunca pegues contraseñas, `JWT_SECRET`, `INTERNAL_API_KEY` ni números de tarjeta.
- Si fue una medida preventiva (se evitó el problema antes de que pasara), márcalo como **(prevención)**.

## Entorno de desarrollo usado (17/11/2026)

| Herramienta | Versión |
|---|---|
| Sistema operativo | Windows 11 Pro (10.0.26100), sin WSL |
| Node.js / npm | 24.21.0 / 11.19.0 |
| Python | 3.14.7 |
| Go | 1.27.4 windows/amd64 |
| PostgreSQL | 18.6 (servicio de Windows `postgresql-x64-18`) |
| Mailpit | 1.34.0 (`C:\mailpit\mailpit.exe`) |

Versiones de las librerías **realmente instaladas** (ver [general.md, G-09](general.md#g-09--las-versiones-instaladas-no-son-las-declaradas)):

| Servicio | Librerías |
|---|---|
| auth | express 4.22.3 · pg 8.23.1 · jsonwebtoken 9.0.3 · bcryptjs 2.4.3 · dotenv 16.6.1 |
| notifications | express 4.22.3 · nodemailer 6.10.1 · dotenv 16.6.1 |
| orders | express 4.22.3 · pg 8.23.1 · jsonwebtoken 9.0.3 · dotenv 16.6.1 |
| web | react 18.3.1 · react-router-dom 6.28.0 · vite 5.4.11 · @vitejs/plugin-react 4.3.4 · html5-qrcode 2.3.8 |
| events | fastapi 0.115.5 · pydantic 2.14.3 · uvicorn 0.32.1 · psycopg 3.2.13 · psycopg-pool 3.3.3 · PyJWT 2.10.1 |
| tickets | lo mismo que events + reportlab 4.2.5 · qrcode 8.0 · pillow 13.0.0 |
| payments | pgx v5.7.1 · godotenv v1.5.1 |
| checkin | pgx v5.7.1 · golang-jwt v5.2.1 · godotenv v1.5.1 |
