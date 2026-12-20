# EntradasYa con Docker y Docker Hub

Cada uno de los **8 servicios** tiene su propio `Dockerfile` y se publica como **una imagen** en Docker Hub. Cada imagen corre en **un solo contenedor**.

| Servicio | Tecnología | Dockerfile | Imagen en Docker Hub | Puerto |
|---|---|---|---|---|
| web | React + Nginx | [entradasya-web](https://github.com/soluciones-lp/entradasya-web/blob/develop/Dockerfile) | `<usuario>/entradasya-web` | 80 |
| auth | Node.js | [entradasya-auth](https://github.com/soluciones-lp/entradasya-auth/blob/develop/Dockerfile) | `<usuario>/entradasya-auth` | 3001 |
| events | Python | [entradasya-events](https://github.com/soluciones-lp/entradasya-events/blob/develop/Dockerfile) | `<usuario>/entradasya-events` | 3002 |
| orders | Node.js | [entradasya-orders](https://github.com/soluciones-lp/entradasya-orders/blob/develop/Dockerfile) | `<usuario>/entradasya-orders` | 3003 |
| payments | Go | [entradasya-payments](https://github.com/soluciones-lp/entradasya-payments/blob/develop/Dockerfile) | `<usuario>/entradasya-payments` | 3004 |
| tickets | Python | [entradasya-tickets](https://github.com/soluciones-lp/entradasya-tickets/blob/develop/Dockerfile) | `<usuario>/entradasya-tickets` | 3005 |
| notifications | Node.js | [entradasya-notifications](https://github.com/soluciones-lp/entradasya-notifications/blob/develop/Dockerfile) | `<usuario>/entradasya-notifications` | 3006 |
| checkin | Go | [entradasya-checkin](https://github.com/soluciones-lp/entradasya-checkin/blob/develop/Dockerfile) | `<usuario>/entradasya-checkin` | 3007 |

PostgreSQL y Mailpit usan sus imágenes oficiales (`postgres:16-alpine`, `axllent/mailpit`). No se suben a Docker Hub.

---

## Paso 1. Instalar Docker

### En Windows (tu laptop)

1. Abre PowerShell **como administrador** y activa WSL 2:
   ```powershell
   wsl --install
   ```
   Reinicia la PC si te lo pide.
2. Descarga **Docker Desktop** desde https://www.docker.com/products/docker-desktop/ e instálalo con la opción **"Use WSL 2 instead of Hyper-V"** marcada.
3. Abre Docker Desktop y espera a que diga **"Engine running"**.
4. Comprueba la instalación en una terminal nueva:
   ```powershell
   docker --version
   docker compose version
   docker run hello-world
   ```

> ⚠️ Docker usa el puerto **80** para la web. Si XAMPP o IIS están encendidos, apágalos primero (es el mismo conflicto de la bitácora D-05).

### En Ubuntu (opcional, si tu PC usa Linux)

```bash
# 1. Quitar versiones viejas (puede decir que no hay nada instalado: es normal)
sudo apt remove -y docker.io docker-doc docker-compose podman-docker containerd runc

# 2. Agregar el repositorio oficial de Docker
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# 3. Instalar Docker Engine y el plugin de Compose
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 4. Usar docker sin sudo (cierra la sesión SSH y vuelve a entrar después)
sudo usermod -aG docker $USER

# 5. Comprobar
docker --version
docker compose version
docker run hello-world
```

> ⚠️ Si en el servidor ya corren Nginx y PostgreSQL de la versión 1 (instalados a mano), ocupan los puertos 80 y 5432. Detenlos antes de levantar los contenedores:
> `sudo systemctl stop nginx postgresql`

---

## Paso 2. Crear la cuenta de Docker Hub

1. Regístrate en https://hub.docker.com (el plan gratuito permite repositorios públicos ilimitados).
2. Crea un token: **Account settings → Personal access tokens → Generate new token**, con permiso **Read & Write**. Cópialo: solo se muestra una vez.
3. Inicia sesión desde la terminal. Te pedirá la contraseña: pega el **token**, no tu contraseña.
   ```bash
   docker login -u TU_USUARIO
   ```
   Debe responder `Login Succeeded`.

No hace falta crear los repositorios a mano: Docker Hub los crea en el primer `push`.

---

## Paso 3. Clonar los 8 repositorios y configurar las variables

El código de cada servicio está en su propio repositorio. Compose los busca en una carpeta `repos` **junto** a este proyecto:

```
mi-carpeta/
├── eventos/              ← este proyecto (Compose está en infra/docker)
└── repos/
    ├── entradasya-web/
    ├── entradasya-auth/
    └── ... (los 8)
```

Desde la raíz de este proyecto, clona la rama `develop` de los 8. Son públicos: no necesitas iniciar sesión.

```powershell
# PowerShell
foreach ($s in 'web','auth','events','orders','payments','tickets','notifications','checkin') { git clone -b develop "https://github.com/soluciones-lp/entradasya-$s.git" "../repos/entradasya-$s" }
```

```bash
# Linux o Git Bash
for s in web auth events orders payments tickets notifications checkin; do
  git clone -b develop https://github.com/soluciones-lp/entradasya-$s.git ../repos/entradasya-$s
done
```

Si los tienes en otra carpeta, indícala en `REPOS_DIR` dentro de `.env`.

En la carpeta `infra/docker`:

```bash
cp .env.example .env        # en PowerShell: Copy-Item .env.example .env
```

Abre `.env` y cambia **todos** los valores: tu `DOCKERHUB_USER`, un `JWT_SECRET` de 32 caracteres o más, la `INTERNAL_API_KEY` y una contraseña por base de datos. El `.env` está en `.gitignore`: **nunca lo subas al repositorio**.

---

## Paso 4. Construir las 8 imágenes

Desde `infra/docker`:

```bash
docker compose build
docker images | grep entradasya     # en PowerShell: docker images | findstr entradasya
```

Deben aparecer las 8 imágenes `TU_USUARIO/entradasya-<servicio>` con la etiqueta `v4`.

<details>
<summary>Lo mismo, una imagen a la vez (sin Compose)</summary>

Desde la raíz del proyecto, cambiando `TU_USUARIO`:

```bash
docker build -t TU_USUARIO/entradasya-web:v4           ../repos/entradasya-web
docker build -t TU_USUARIO/entradasya-auth:v4          ../repos/entradasya-auth
docker build -t TU_USUARIO/entradasya-events:v4        ../repos/entradasya-events
docker build -t TU_USUARIO/entradasya-orders:v4        ../repos/entradasya-orders
docker build -t TU_USUARIO/entradasya-payments:v4      ../repos/entradasya-payments
docker build -t TU_USUARIO/entradasya-tickets:v4       ../repos/entradasya-tickets
docker build -t TU_USUARIO/entradasya-notifications:v4 ../repos/entradasya-notifications
docker build -t TU_USUARIO/entradasya-checkin:v4       ../repos/entradasya-checkin
```
</details>

---

## Paso 5. Subir las imágenes a Docker Hub

```bash
docker compose push
```

O una por una: `docker push TU_USUARIO/entradasya-auth:v4` (y así con las demás).

Revisa en https://hub.docker.com/repositories que están los 8 repositorios.

---

## Paso 6. Levantar los contenedores

```bash
docker compose up -d
docker compose ps
```

Debe haber **10 contenedores** en estado `running`: los 8 servicios, `postgres` y `mailpit`. Cada servicio corre en un solo contenedor.

La primera vez, PostgreSQL crea las 6 bases, sus usuarios y las tablas de cada servicio ([postgres/01-init.sh](postgres/01-init.sh) y [postgres/02-schemas.sh](postgres/02-schemas.sh)).

| Qué | Dirección |
|---|---|
| Web | http://localhost |
| Correos de prueba (Mailpit) | http://localhost:8025 |

Comprobar que todo responde a través del gateway:

```bash
curl http://localhost/api/events
curl -X POST http://localhost/api/auth/register -H "Content-Type: application/json" \
     -d '{"name":"Ana","email":"ana@test.com","password":"secreto123"}'
```

Revisar el `/health` de los 7 servicios internos (no tienen puerto publicado). Se consultan todos desde el contenedor de `orders`, porque las imágenes de `payments` y `checkin` son distroless y no traen `wget` ni shell. En PowerShell, ejecuta solo la línea de `docker compose exec` cambiando `$s` por el servicio, por ejemplo `payments:3004`:

```bash
for s in auth:3001 events:3002 orders:3003 payments:3004 tickets:3005 notifications:3006 checkin:3007; do
  docker compose exec orders wget -qO- http://$s/health; echo "  <- $s"
done
```

---

## Paso 7. Usar las imágenes en otra máquina (el servidor)

Este es el objetivo de Docker Hub: en el servidor **no se compila nada**, solo se descargan las imágenes.

```bash
git clone https://github.com/soluciones-lp/eventos.git
# clona también los 8 repositorios (Paso 3): PostgreSQL toma de ahí las tablas de cada servicio
cd eventos/infra/docker
cp .env.example .env && nano .env      # los mismos valores que usaste al construir
docker compose pull                    # descarga las 8 imágenes desde Docker Hub
docker compose up -d --no-build
```

---

## Comandos útiles

| Para | Comando |
|---|---|
| Ver los logs de un servicio | `docker compose logs -f orders` |
| Reiniciar un servicio | `docker compose restart tickets` |
| Detener todo | `docker compose down` |
| Detener todo **y borrar las bases** | `docker compose down -v` |
| Publicar una versión nueva | actualiza los repositorios con `git pull`, cambia `TAG=v5` en `.env`, luego `docker compose build` y `docker compose push` |

## Problemas frecuentes

- **`port is already allocated` en el 80 o el 8025**: otro programa usa el puerto (XAMPP, IIS o el Nginx del servidor). Apágalo (en XAMPP: botón **Stop** de Apache) o pon `WEB_PORT=8088` en `.env` y abre http://localhost:8088 (el 8080 lo usa el Tomcat de XAMPP).
- **`blob upload unknown to registry` al hacer `docker compose push`**: Compose sube las 8 imágenes a la vez y, como comparten capas base, Docker Hub pierde alguna subida. Súbelas de a una:
  ```powershell
  foreach ($s in 'web','auth','events','orders','payments','tickets','notifications','checkin') { docker push "TU_USUARIO/entradasya-${s}:v4" }
  ```
- **`denied: requested access to the resource is denied` al hacer push**: no hiciste `docker login`, o `DOCKERHUB_USER` no coincide con tu usuario.
- **`falta el repositorio entradasya-...` en los logs de `postgres`, o `docker compose build` dice que no encuentra una ruta o pide permisos (`--allow=fs.read`)**: falta clonar algún repositorio en `../repos` (Paso 3), o `REPOS_DIR` apunta a otra carpeta. Si Docker creó carpetas vacías `entradasya-...`, bórralas antes de clonar.
- **Las tablas no se crearon**: los scripts de PostgreSQL solo corren con el volumen vacío. Ejecuta `docker compose down -v` y luego `docker compose up -d`.
- **`exec ... no such file or directory` o `$'\r'` en los `.sh`**: el archivo tiene saltos de línea de Windows. El `.gitattributes` del proyecto lo evita; si pasa, vuelve a clonar el repositorio.
