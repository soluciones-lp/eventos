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

```bash
sudo bash infra/ubuntu/instalar.sh            # desde la raíz del repositorio
```

En WSL, el proyecto de Windows se ve en `/mnt/d/...`:

```bash
sudo bash "/mnt/d/diplomado/MODULO III/proyecto/infra/ubuntu/instalar.sh"
```

**Se puede ejecutar todas las veces que haga falta.** La segunda vez copia el código nuevo, recompila y reinicia los servicios. No cambia las contraseñas ni borra datos.

Variables opcionales:
- `PUBLIC_URL=http://<ip-del-servidor>`: la dirección del enlace "Mis entradas" en el correo. Por defecto, `http://localhost`.
- `NODE_VERSION=24.21.0`: la versión de Node.js que se descarga de nodejs.org (Node no está en los repositorios de Ubuntu 26.04).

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
