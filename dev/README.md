# dev: levantar todo EntradasYa en Windows (solo desarrollo)

| Archivo | Qué hace |
|---|---|
| `iniciar.cmd` | Abre Mailpit, los 7 servicios y la web, cada uno en su propia ventana. Si alguno ya está corriendo, no lo abre otra vez. Al final muestra cuáles responden. |
| `estado.cmd` | Muestra qué está corriendo, consultando `/health` de cada servicio. |
| `detener.cmd` | Cierra las ventanas que abrió `iniciar.cmd` y todo lo que siga escuchando en los puertos del proyecto, **incluso lo que abriste a mano**. |

Se pueden abrir con doble clic o desde una terminal: `.\dev\iniciar.cmd`.

## Requisitos (una sola vez)

- Los 8 repositorios `entradasya-<servicio>` clonados en una carpeta `repos` junto a este proyecto ([cómo clonarlos](../infra/docker/README.md#paso-3-clonar-los-8-repositorios-y-configurar-las-variables)). Si están en otra carpeta, define la variable de entorno `REPOS_DIR` con la ruta completa.
- PostgreSQL con las bases creadas y el `.env` de cada servicio (ver el README de cada uno).
- `npm ci` en `auth`, `notifications`, `orders` y `web`.
- `.venv` creado en `events` y `tickets` (`python -m venv .venv` y `.venv\Scripts\python -m pip install -r requirements.txt`).
- Go instalado (para `payments` y `checkin`).
- Mailpit en `C:\mailpit\mailpit.exe`. Si está en otra carpeta, cambia `$MailpitExe` en `entradasya-dev.ps1`.

## Si algo sale en rojo o amarillo

Mira la ventana de ese servicio: queda abierta mostrando el error. Los casos más comunes:

| Mensaje en la ventana | Causa |
|---|---|
| `EADDRINUSE` / `address already in use` | Ese puerto ya lo usa otro programa. Ejecuta `estado.cmd` o `detener.cmd`. |
| `Falta la variable de entorno ...` | Falta el `.env` del servicio, o le falta una línea. |
| `503` en el estado | El servicio arrancó, pero no llega a PostgreSQL (o a Mailpit, en el caso de notifications). |
| `go: no se reconoce` | Go no está en el PATH. Cierra y vuelve a abrir la terminal después de instalarlo. |

Los `.cmd` llaman a `entradasya-dev.ps1` con `-ExecutionPolicy Bypass`. Así no hace falta cambiar la política de seguridad de PowerShell en tu PC.
