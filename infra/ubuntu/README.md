# Versión 1: instalación en Ubuntu, sin contenedores (histórico)

> **Ya no se usa.** EntradasYa se despliega en Kubernetes: ver [docs/kubernetes.md](../../docs/kubernetes.md) e [infra/kubernetes](../kubernetes/README.md). No hace falta Ubuntu para ejecutar ni evaluar el proyecto.

Esta carpeta se conserva porque fue la primera etapa del proyecto: la versión 1 pedía instalar los servicios directamente en un servidor.

## Qué cambió al pasar a Kubernetes

| | Versión 1: Ubuntu | Ahora: Kubernetes |
|---|---|---|
| Cómo corre cada servicio | Un proceso de systemd | Un contenedor dentro de un Pod |
| Programas necesarios | Node.js, Python y Go instalados en el servidor | Cada imagen trae lo suyo |
| Si un servicio se cae | systemd lo reinicia en esa misma máquina | Kubernetes lo reinicia o crea otro Pod |
| Contraseñas | Archivos en `/etc/entradasya` | Un Secret del clúster |
| Entrada de los usuarios | Nginx en el servidor | Nginx en el Pod `web`, con un balanceador público |
| Volver a la versión anterior | Reinstalar el código anterior | `kubectl rollout undo` |

## Qué instala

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

Solo si quieres reproducir la versión 1. El código está en 8 repositorios públicos. Clónalos en una carpeta `repos` **junto** a este proyecto:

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

## El despliegue automático que tuvo

La versión 1 incluía un pipeline, "Desplegar", que actualizaba el servidor. Usaba un **runner propio**: un programa instalado en el servidor que ejecutaba los trabajos de GitHub Actions.

Se retiró en diciembre de 2026 por dos motivos:

- El proyecto pasó a Kubernetes y ya no hay un servidor Ubuntu que actualizar.
- Los repositorios se hicieron públicos. Con un runner propio en un repositorio público, un desconocido podría proponer un pull request que se ejecute en nuestra máquina.

El pipeline y el instalador del runner siguen disponibles en el [historial](https://github.com/soluciones-lp/eventos/blob/a21413c/.github/workflows/desplegar.yml). Las pruebas de ese despliegue están en la [bitácora](../../bitacora/general.md).

Los 8 pipelines de los servicios no usan ese runner: corren en las máquinas de GitHub.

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
