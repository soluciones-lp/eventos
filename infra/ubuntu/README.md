# Instalación en Ubuntu (servidor o WSL)

`instalar.sh` deja EntradasYa v1 completo funcionando en una máquina Ubuntu 24.04 o 26.04, sin contenedores, como pide la v1:

| Qué | Dónde |
|---|---|
| Código de los servicios | `/opt/entradasya/servicios/<servicio>` |
| Variables de entorno (una por servicio) | `/etc/entradasya/<servicio>.env` (permisos 640) |
| Secretos generados una sola vez | `/etc/entradasya/secrets/` (`jwt_secret`, `internal_api_key`, `db_<servicio>`) |
| PDF de las entradas | `/var/lib/entradasya/tickets` |
| Web compilada | `/var/www/entradasya` (la sirve Nginx) |
| Servicios | systemd: `entradasya-auth`, `entradasya-events`, …, `entradasya-mailpit` |
| Bases de datos | PostgreSQL local: `<servicio>_db` con su usuario `<servicio>_user` |

Todos los servicios corren con el usuario del sistema `entradasya`, no con root.

## Ejecutarlo

El código de los servicios está en 8 repositorios. Clónalos antes en una carpeta `repos` **junto** a este proyecto. El servidor usa la rama `main` de cada uno:

```bash
for s in web auth events orders payments tickets notifications checkin; do
  git clone -b main https://github.com/soluciones-lp/entradasya-$s.git ../repos/entradasya-$s
done
```

```bash
sudo bash infra/ubuntu/instalar.sh            # desde la raíz del repositorio
```

En WSL, el proyecto de Windows se ve en `/mnt/d/...`:

```bash
sudo bash "/mnt/d/diplomado/MODULO III/proyecto/infra/ubuntu/instalar.sh"
```

**Se puede ejecutar todas las veces que haga falta.** La segunda vez copia el código nuevo, recompila y reinicia los servicios. No cambia las contraseñas ni borra datos. Si al final algún servicio no responde, termina con error.

Para actualizar uno solo: `sudo bash infra/ubuntu/instalar.sh --solo auth`. Si los repositorios están en otra carpeta, pasa las dos rutas al final: `instalar.sh [--solo servicio] <proyecto> <repos>`.

Variables opcionales:
- `PUBLIC_URL=http://<ip-del-servidor>`: la dirección del enlace "Mis entradas" en el correo. Por defecto, `http://localhost`.
- `NODE_VERSION=24.21.0`: la versión de Node.js que se descarga de nodejs.org (Node no está en los repositorios de Ubuntu 26.04).

## Pipeline de despliegue (criterio de aceptación 4)

Hay dos tipos de pipeline:

- **En cada repositorio `entradasya-<servicio>`:** cada push a `develop` pasa los scanners, prueba la imagen y la publica firmada. No toca el servidor.
- **En este repositorio, [`desplegar.yml`](../../.github/workflows/desplegar.yml):** instala en el servidor la rama `main` de los servicios.

Para llevar un cambio al servidor:

1. Fusiona `develop` con `main` en el repositorio del servicio.
2. Aquí, entra en **Actions → Desplegar → Run workflow** y elige el servicio, o `todo`.

También se ejecuta solo, con `todo`, cuando cambian en `main` el instalador, Nginx o el propio pipeline. El despliegue reinicia solo el servicio elegido y comprueba su `/health`. Si no responde, el pipeline sale en rojo.

### El secreto REPOS_TOKEN

Los repositorios son privados y el pipeline de este no puede leerlos por sí solo. Necesita un token de **solo lectura**, que se crea una vez:

1. En GitHub: **Settings (de tu cuenta) → Developer settings → Fine-grained tokens → Generate new token**.
2. **Resource owner:** `soluciones-lp`. **Only select repositories:** los 8 `entradasya-<servicio>`.
3. **Permissions → Repository permissions → Contents:** `Read-only`. Nada más.
4. Copia el token. En este repositorio: **Settings → Secrets and variables → Actions → New repository secret**, con el nombre `REPOS_TOKEN`.

El token vence en la fecha que elijas. Cuando pase, el despliegue falla al descargar los repositorios: genera otro y actualiza el secreto.

### El runner

GitHub no puede entrar al servidor desde internet (y menos a un WSL), así que el servidor tiene un **runner propio** que se conecta a GitHub y espera trabajos. Se instala una sola vez:

1. En GitHub: **Settings → Actions → Runners → New self-hosted runner**, Linux x64. Copia el valor de `--token` de la línea `./config.sh ...` (vence en 1 hora).
2. En el servidor:
   ```bash
   sudo bash infra/ubuntu/instalar-runner.sh https://github.com/<usuario>/<repositorio>
   ```
   Pide el token, sin mostrarlo en pantalla.

El runner corre como el usuario `github-runner`. Lo **único** que puede hacer como root es ejecutar `instalar.sh` del repositorio descargado (regla en `/etc/sudoers.d/entradasya-deploy`).

⚠️ **Usa el runner propio solo con un repositorio privado.** En un repositorio público, cualquiera puede abrir un pull request con un pipeline que se ejecutaría en tu servidor. GitHub lo advierte en su documentación de runners propios.

## Comandos útiles

```bash
systemctl status 'entradasya-*'                 # estado de todos
sudo systemctl restart entradasya-orders        # reiniciar uno
journalctl -u entradasya-orders -f              # ver los logs en vivo
journalctl -u entradasya-orders -n 100          # últimas 100 líneas
curl -s localhost:3003/health                   # chequeo de salud directo
```

## En WSL

- Desde Windows se entra con **http://localhost** (la web) y **http://localhost:8025** (Mailpit).
- **Antes de abrirlas, cierra los servicios de Windows con `dev\detener.cmd`.** Si no, `localhost:8025` muestra el Mailpit de Windows y no el de Ubuntu, porque los dos usan el mismo puerto.
- WSL agrega las carpetas de Windows al PATH de Linux. Por eso `npm` dentro de Ubuntu puede ser el de Windows. El script fija un PATH solo de Linux.
