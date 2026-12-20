# Bitácora general: entorno compartido

Problemas que afectan a todos los grupos, sin importar el servicio.

## Desarrollo local (Windows)

### G-01 · Los comandos `sudo` y `apt` no existen en Windows
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** las guías de instalación usan `sudo apt install ...`, pero en la PC con Windows no hay Linux. `wsl -l -v` responde: `El Subsistema de Windows para Linux no está instalado`.
- **Causa:** el servidor del proyecto es Ubuntu, pero el desarrollo se hace en Windows.
- **Solución:** desarrollar directamente en Windows. Node, Python, Go, PostgreSQL y Mailpit tienen instaladores para Windows. Los comandos `sudo` quedan solo para el servidor Ubuntu.
- **Para no repetirlo:** si alguien quiere practicar los comandos de Linux antes del despliegue, puede instalar WSL (`wsl --install` como administrador y reiniciar). No es obligatorio.

### G-02 · `psql` pide la contraseña de `postgres`
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** `psql: error: falló la conexión al servidor en «localhost» (::1), puerto 5432: fe_sendauth: no password supplied`
- **Causa:** el instalador de PostgreSQL para Windows crea el superusuario `postgres` con la contraseña elegida durante la instalación, y la conexión exige contraseña.
- **Solución:** crear el usuario y la base de cada servicio con un script ejecutado en la terminal propia, escribiendo la contraseña cuando la pide:
  ```powershell
  & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -U postgres -f crear-<servicio>-db.sql
  ```
  Después, cada servicio usa **su propio usuario** (`auth_user`, `events_user`…), nunca `postgres`.
- **Para no repetirlo:** la contraseña de `postgres` no se escribe en el chat, ni en el repositorio, ni en un `.env`.

### G-03 · `psql` muestra símbolos raros y falla con caracteres especiales
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** `ERROR: secuencia de bytes no válida para codificación «UTF8»: 0x85` al usar `…` en una consulta, y acentos mostrados como `�` (por ejemplo, `Tabla �public.users�`).
- **Causa:** la consola de Windows usa la codificación WIN1252, y la base de datos usa UTF-8.
- **Solución:** antes de ejecutar `psql`, definir la codificación del cliente:
  ```powershell
  $env:PGCLIENTENCODING = "UTF8"
  ```
- **Para no repetirlo:** usar solo ASCII en los scripts `.sql`, o definir `PGCLIENTENCODING`. Los datos guardados por los servicios no se ven afectados.

### G-04 · `EADDRINUSE: address already in use :::3001`
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** al ejecutar `npm start` en auth, el servicio no arranca y muestra `Error: listen EADDRINUSE: address already in use :::3001`.
- **Causa:** había una copia de auth corriendo en segundo plano, que quedó abierta después de unas pruebas.
- **Solución:** ver qué programa usa el puerto y cerrarlo:
  ```powershell
  Get-NetTCPConnection -LocalPort 3001 -State Listen | Select-Object OwningProcess
  Get-CimInstance Win32_Process -Filter "ProcessId=<id>" | Select-Object CommandLine
  Stop-Process -Id <id>
  ```
- **Para no repetirlo:** usar `dev\estado.cmd` para ver qué está corriendo y `dev\detener.cmd` para cerrar todo. Ver [dev/README.md](../dev/README.md).

### G-05 · Dos servidores de Vite compiten por el puerto 5173
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** `npm run dev -- --strictPort` termina con un error porque el puerto 5173 está ocupado. Sin `--strictPort`, Vite usa el 5174 sin avisar claramente, y el proxy queda apuntando al servidor viejo.
- **Causa:** ya había un `npm run dev` abierto en otra terminal.
- **Solución:** usar el servidor que ya estaba abierto. Vite se reinicia solo al cambiar `.env`; si no lo hace, cerrarlo con `Ctrl + C` y volver a abrirlo.

### G-06 · `localhost` se resuelve a IPv6 (`::1`) en Windows (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma observado:** el error de G-02 muestra `«localhost» (::1)`: en Windows, `localhost` se intenta primero por IPv6.
- **Riesgo:** un programa que solo escucha en IPv4 (`0.0.0.0`) no recibe la conexión, y el error parece un "servicio caído".
- **Medida tomada:** en los `.env`, las direcciones entre servicios usan `127.0.0.1` (`EVENTS_URL=http://127.0.0.1:3002`, `SMTP_HOST=127.0.0.1`, etc.).

### G-07 · Mailpit: cuál de los 10 archivos descargar
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** la página de versiones de Mailpit (https://github.com/axllent/mailpit/releases/latest) ofrece 10 archivos, y no queda claro cuál corresponde.
- **Solución:** para Windows con procesador Intel o AMD, `mailpit-windows-amd64.zip`. Se descomprime en `C:\mailpit\` y se ejecuta `mailpit.exe`; no requiere instalación. Puertos: **1025** para recibir correos (SMTP) y **8025** para la bandeja web.
- **Cómo saber la arquitectura:** `go version` o `echo $env:PROCESSOR_ARCHITECTURE` (`AMD64` → amd64; `ARM64` → arm64). En Ubuntu: `mailpit-linux-amd64.tar.gz`.

### G-08 · Go recién instalado no se reconoce en las terminales abiertas (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Riesgo:** el instalador de Go agrega `C:\Program Files\Go\bin` al PATH, pero las terminales que ya estaban abiertas no lo ven y responden `go : El término 'go' no se reconoce...`.
- **Solución:** cerrar y volver a abrir la terminal (o VS Code), o recargar el PATH en la terminal actual:
  ```powershell
  $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
  ```
- **Medida tomada:** `dev\entradasya-dev.ps1` recarga el PATH antes de abrir los servicios.

### G-09 · Las versiones instaladas no son las declaradas
- **Fecha:** 17/11/2026 · **Tipo:** versiones
- **Síntoma:** `package.json` pide `express ^4.21.1`, pero se instaló la **4.22.3**. `pg ^8.13.1` quedó en **8.23.1**. En Python, `pillow` (que llega a través de `qrcode[pil]`) quedó en **13.0.0** y `pydantic` en **2.14.3**, y ninguno de los dos está fijado en `requirements.txt`.
- **Causa:** el `^` de npm acepta cualquier versión menor nueva, y pip instala la última versión de las dependencias indirectas.
- **Riesgo:** el servidor Ubuntu puede instalar versiones distintas de las probadas en Windows, y algo que funcionaba puede fallar al desplegar.
- **Solución propuesta (pendiente de acordar):**
  - Node: subir al repositorio el `package-lock.json` y en el servidor instalar con `npm ci`, que respeta exactamente el lock.
  - Python: congelar las versiones probadas con `.venv\Scripts\python -m pip freeze > requirements.lock.txt` e instalar en el servidor con `pip install -r requirements.lock.txt`.
  - Go: `go.sum` ya fija las versiones exactas (ver [payments.md](payments.md)).

### G-10 · PowerShell bloquea scripts `.ps1` y muestra mal los acentos (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Riesgo:** en Windows, la política de ejecución por defecto impide ejecutar `.ps1` (`la ejecución de scripts está deshabilitada en este sistema`). Además, Windows PowerShell 5.1 lee como ANSI los archivos UTF-8 sin BOM, y los acentos se ven mal.
- **Medida tomada:** `dev\iniciar.cmd`, `detener.cmd` y `estado.cmd` llaman al script con `-ExecutionPolicy Bypass`, solo para esa ejecución y sin cambiar la configuración del equipo. `entradasya-dev.ps1` está guardado como UTF-8 con BOM.

## Despliegue (Ubuntu 26.04 en WSL, con `infra/ubuntu/instalar.sh`)

Ensayo del despliegue en un Ubuntu 26.04.1 LTS dentro de WSL 2, antes de tener el servidor real. Ver [infra/ubuntu/README.md](../infra/ubuntu/README.md).

### D-01 · En WSL, `npm` dentro de Ubuntu era el `npm` de Windows
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Síntoma:** en un Ubuntu recién instalado, sin Node, `npm --version` respondía `11.19.0` (la versión de Windows), mientras que `node` respondía `NO`.
- **Causa:** WSL agrega las carpetas del PATH de Windows al PATH de Linux. `npm` encontraba el `npm.cmd` de Windows.
- **Solución:** `instalar.sh` fija al inicio un PATH solo de Linux (`export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`). En el servidor real no pasa, pero conviene saberlo si se prueba en WSL.

### D-02 · Node.js no está en los repositorios de Ubuntu 26.04
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** `apt-cache policy nodejs` no muestra ningún candidato.
- **Solución:** `instalar.sh` descarga el binario oficial de nodejs.org (`node-v24.21.0-linux-x64.tar.xz`, la misma versión usada en Windows) y lo deja en `/usr/local/lib/nodejs`, con enlaces en `/usr/local/bin`.

### D-03 · Go fallaba al compilar: `fatal error: errno.h: No such file or directory`
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Síntoma:** `go build` de payments terminaba con decenas de errores `# runtime/cgo ... fatal error: errno.h / pthread.h / stdint.h: No such file or directory`.
- **Causa:** Ubuntu tenía `gcc` instalado (lo trajo `golang-go`), y con `gcc` presente Go activa `cgo` por defecto. Pero faltaban las cabeceras de C (`libc6-dev`).
- **Solución:** compilar con `CGO_ENABLED=0 go build -o bin/payments .`. Nuestros servicios no usan C, y el binario queda independiente: funciona en cualquier Linux sin librerías extra.

### D-04 · `instalar.sh`: `$4: unbound variable`
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Síntoma:** el script se detenía en el paso 9 con `line 171: $4: unbound variable`.
- **Causa:** `set -u` detiene el script si se usa una variable que no existe, y la función que crea los servicios de systemd usaba un 4.º parámetro opcional.
- **Solución:** `${4:-}` (vacío si no viene). Se volvió a ejecutar el script y siguió sin problemas: está hecho para ejecutarse varias veces.

### D-05 · Desde Windows, `http://localhost` abre Apache y no el Nginx de Ubuntu
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Síntoma:** desde Windows, `http://localhost/api/events` responde `404`, aunque dentro de Ubuntu `curl http://127.0.0.1/api/events` responde `200`.
- **Causa:** el puerto 80 de Windows lo ocupa `httpd` (Apache, por ejemplo de XAMPP), y Windows atiende `localhost:80` antes de reenviarlo a WSL.
- **Solución:** entrar por la IP de Ubuntu: `hostname -I` dentro de Ubuntu (por ejemplo, `http://172.20.168.195`). La IP puede cambiar al reiniciar WSL. Otra opción es detener Apache mientras se prueba.
- **Se repitió (18/11/2026)** al instalar en una segunda máquina (`laptop-fpl`), que también tiene XAMPP. Opciones: entrar por la IP de Ubuntu, detener Apache en el XAMPP Control Panel, o mover Apache a otro puerto (`Listen 8081` en `httpd.conf`).
- **Para no repetirlo:** antes de instalar en WSL, revisar si algo usa el puerto 80 de Windows: `Get-NetTCPConnection -LocalPort 80 -State Listen`.

### D-06 · Saltos de línea de Windows en los scripts de Linux (prevención)
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Riesgo:** si Git convierte `instalar.sh` a CRLF en Windows, Linux falla con `$'\r': command not found`.
- **Medida tomada:** `.gitattributes` fuerza LF en `*.sh`, `*.conf` y `*.sql`, y CRLF en `*.cmd` y `*.ps1`.

### D-08 · Nginx respondía 200 con la web en rutas `/api/` desconocidas
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Síntoma:** `curl http://127.0.0.1/api/payments` respondía `200` con el HTML de la web.
- **Causa:** ninguna regla coincidía con `/api/payments` (payments es interno a propósito), así que caía en `location /`, que devuelve `index.html` para que funcionen las rutas de React. No era un hueco de seguridad, porque la petición nunca llegaba a payments, pero confundía al depurar.
- **Solución:** en `infra/nginx/entradasya.conf`, una regla `location /api/ { return 404 '{"error":"NOT_FOUND",...}'; }`. Las rutas más específicas (`/api/auth`, `/api/events`…) siguen ganando.
- **Nota:** justo después de `systemctl reload nginx`, las peticiones pueden seguir atendiéndose unos instantes con la configuración vieja. Conviene esperar un segundo antes de probar.

### D-09 · El runner avisa `Unable to locate package libicu80` al instalarse
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Síntoma:** `instalar-runner.sh` muestra `E: Unable to locate package libicu80` y `libicu79`, pero termina bien.
- **Causa:** `installdependencies.sh` del runner de GitHub (v2.338.2) prueba varios nombres de la librería ICU, empezando por los más nuevos. Ubuntu 26.04 trae `libicu78`.
- **Comprobación:** `dpkg -l | grep libicu` muestra `libicu78`, y el log del runner dice `Listening for Jobs`. No hay que hacer nada.

### D-10 · Runner propio y repositorio público
- **Fecha:** 17/11/2026 · **Tipo:** despliegue
- **Riesgo:** con un runner propio (self-hosted) en un repositorio **público**, cualquiera puede abrir un pull request con un pipeline que se ejecutaría en nuestra máquina.
- **Medida tomada:** el repositorio se pasó a **privado** antes de registrar el runner. Además, el usuario `github-runner` solo puede ejecutar como root `instalar.sh` (`/etc/sudoers.d/entradasya-deploy`).
- **Actualización (20/12/2026):** el despliegue pasó a Kubernetes. Se eliminó el runner y el pipeline "Desplegar", y después los 9 repositorios se hicieron **públicos**.

### D-11 · GitHub Actions no se ejecuta: "Your account's billing is currently locked"
- **Fecha:** 18/11/2026 · **Tipo:** despliegue
- **Síntoma:** al subir los pipelines, GitHub muestra *"GitHub Actions workflows can't be executed on this repository. Your account's billing is currently locked"* y la ejecución termina en *Startup failure*.
- **Causa:** la facturación de la cuenta personal quedó bloqueada, aunque la cuenta es Free y no tiene deudas ni método de pago. Además, intentar agregar una tarjeta de débito boliviana fue rechazado por el banco (pagos internacionales en línea desactivados).
- **Solución:** crear una **organización gratuita** (`soluciones-lp`), que tiene facturación propia, y transferirle el repositorio: **Settings → Transfer ownership**. Después, `git remote set-url origin https://github.com/soluciones-lp/eventos.git` y volver a registrar el runner con el token del repositorio de la organización.
- **Para no repetirlo:** no hace falta ninguna tarjeta para usar Actions con un runner propio. No insistir con tarjetas rechazadas: los rechazos repetidos pueden empeorar el bloqueo.

### D-12 · El runner dice "already configured" después de borrar `.runner`
- **Fecha:** 18/11/2026 · **Tipo:** despliegue
- **Síntoma:** al registrar el runner en el repositorio nuevo: `Cannot configure the runner because it is already configured`.
- **Causa:** el runner v2.338 renombra su archivo de registro de `.runner` a `.runner_migrated` (y `.credentials` a `.credentials_migrated`). Solo se había borrado `.runner`.
- **Solución:** `sudo ./svc.sh uninstall && sudo rm -f .runner* .credentials* .service` en `/opt/actions-runner`. `instalar-runner.sh` ahora reconoce los dos nombres.

### D-13 · Primer despliegue automático (criterio de aceptación 4)
- **Fecha:** 18/11/2026 · **Tipo:** despliegue
- **Prueba:** push del commit `056b34f` a `main` en `soluciones-lp/eventos`, con cambios en `infra/`, que activa el pipeline "Desplegar todo".
- **Resultado:** el runner `SERVER-FPL-entradasya` recibió el trabajo a las 20:07:38 UTC y terminó a las 20:08:18 UTC: `Job desplegar completed with result: Succeeded` (40 s). Después, los 7 servicios y Nginx seguían `active`.

### D-07 · Resultado del ensayo
- **Fecha:** 17/11/2026
- 7 servicios + Mailpit como servicios de systemd, con el usuario `entradasya`. Nginx 1.28, PostgreSQL 18.6, Go 1.26.8, Python 3.14.4 y Node 24.21.0.
- Flujo completo por Nginx: **20 de 20 pruebas**. Registro, compra, PDF, correo en Mailpit, primer escaneo permitido, segundo rechazado, agotado, pago rechazado con cupos liberados, compra con `notifications` detenido (`systemctl stop`), rutas internas bloqueadas y recarga de `/mis-entradas`.
