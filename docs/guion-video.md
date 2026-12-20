# Guion del video de EntradasYa (15 minutos, 6 integrantes)

No hace falta memorizarlo: léanlo un par de veces y díganlo con sus palabras. Lo que está en **MOSTRAR** es lo que se ve en pantalla; lo que está en cita es lo que se dice.

## Reparto

| # | Tiempo | Quién | Tema |
|---|---|---|---|
| 1 | 0:00 – 1:30 | Rosa | Saludo y servidor web con comandos de Docker (punto 4) |
| 2 | 1:30 – 3:00 | Ruben | Una imagen por servicio (punto 5) |
| 3 | 3:00 – 5:00 | Vale | Imágenes optimizadas (punto 6) |
| 4 | 5:00 – 7:00 | Liz | Repositorios y pipelines (punto 3) |
| 5 | 7:00 – 8:30 | Rosa | Scanners (punto 7) |
| 6 | 8:30 – 11:15 | Luis | Firma, Compose y Falco (punto 8) |
| 7 | 11:15 – 13:15 | Fernando | Qué es EntradasYa, en 20 segundos, y Kubernetes en AWS: arquitectura |
| 8 | 13:15 – 14:45 | Ruben | Kubernetes en AWS: la aplicación funcionando |
| 9 | 14:45 – 15:00 | Fernando | Cierre |

## Qué tener abierto

Cada quien abre lo suyo **antes** de grabar, en este orden. Así solo cambia de pestaña mientras habla.

| Parte | Archivos en VS Code | Navegador | Terminal |
|---|---|---|---|
| 1. Rosa | `docs/punto-4-servidor-web.md` | Puertos 8181 y 8182 de `localhost` | Cualquier carpeta |
| 2. Ruben | `docs/punto-5-imagen-por-servicio.md`, `repos/entradasya-payments/Dockerfile` | — | `infra/docker` |
| 3. Vale | `docs/punto-6-imagenes-optimizadas.md`, `repos/entradasya-auth/Dockerfile`, `repos/entradasya-payments/Dockerfile`, `repos/entradasya-auth/.dockerignore` | — | Cualquier carpeta |
| 4. Liz | `repos/entradasya-auth/.github/workflows/ci.yml` | Repositorios de `soluciones-lp` y la última ejecución de `entradasya-auth` | — |
| 5. Rosa | `docs/punto-7-scanners.md` | El trabajo `seguridad` de esa ejecución | — |
| 6. Luis | `docs/punto-8-firma-compose-y-falco.md`, `infra/docker/docker-compose.yml`, `infra/falco/reglas-entradasya.yaml` | Panel de Falco: http://localhost:2802 | `infra/docker` |
| 7. Fernando | `docs/kubernetes.md`, `infra/kubernetes/01-postgres.yaml`, `infra/kubernetes/10-web.yaml`, `infra/kubernetes/03-auth.yaml` | Portada de la web en AWS | Cualquier carpeta |
| 8. Ruben | — | La web en AWS: una ventana como cliente y otra de incógnito como portero | Cualquier carpeta |

- Las rutas que empiezan por `repos/` están en la carpeta `repos`, **junto** a este proyecto. Las demás están dentro de él.
- Los `.md` se muestran **en GitHub** o en la vista previa de VS Code, para que se vean las tablas y los diagramas.
- Los números de línea pueden cambiar si se edita el archivo. Por eso se indica también qué buscar.

El orden del video no sigue la numeración de la lista: va de lo más simple a la nube, para que se entienda como una historia.

---

## 1. Saludo y servidor web con comandos de Docker — Rosa (1:30)

**MOSTRAR:** la página http://localhost:8181 durante el saludo. Después, la terminal con `docker ps --filter name=web-`: deben salir `web-nginx`, `web-apache` y `web-tomcat`.

> Buenas. Somos Rosa, Ruben, Vale, Liz, Luis y Fernando, y vamos a mostrar cómo llevamos nuestro proyecto, EntradasYa, desde un contenedor en nuestra máquina hasta un clúster en la nube.
>
> Empezamos por lo básico: levantar un servidor web solo con comandos, sin Dockerfile.
>
> Levantamos tres: Nginx, Apache y Tomcat. Este es el comando de Nginx.

**MOSTRAR:** `docs/punto-4-servidor-web.md`, sección **Los comandos**. Es esta línea; no hace falta ejecutarla:

```bash
docker run -d --name web-nginx --network red-web -p 8181:80 -v datos-web:/usr/share/nginx/html nginx:1.30-alpine
```

Señalar `-p`, `--network` y `-v` al nombrarlos.

> Tiene tres partes importantes. Con `-p` mapeamos los puertos: el 8181 de mi máquina lleva al 80 del contenedor. Con `--network` lo conectamos a una red propia, donde los contenedores se encuentran por su nombre. Y con `-v` usamos un volumen, que guarda la página fuera del contenedor.

**MOSTRAR:** el diagrama del mismo documento, sección **Lo que se levanta**.

> Por eso los tres servidores muestran la misma página: leen el mismo volumen. Y si borro un contenedor y lo creo de nuevo, la página sigue ahí.

**HACER:** recargar http://localhost:8181 y http://localhost:8182.

> Con esa base, Ruben explica cómo empaquetamos nuestros propios servicios.

---

## 2. Una imagen por servicio — Ruben (1:30)

**MOSTRAR:** `repos/entradasya-payments/Dockerfile`, el más corto. Al decir "la imagen es el paquete", pasar al diagrama de `docs/punto-5-imagen-por-servicio.md`, sección **Imagen y contenedor**.

> Nuestro proyecto tiene ocho microservicios: la web, la autenticación, los eventos, las órdenes, los pagos, las entradas, las notificaciones y el check-in. Para cada uno escribimos un Dockerfile, que es la receta para construir su imagen. La imagen es el paquete con el programa y todo lo que necesita. El contenedor es esa imagen en ejecución.

**HACER:** en la terminal, dentro de `infra/docker`, ejecutar `docker compose ps`.

> Aquí se ven corriendo: ocho servicios, cada uno en su propio contenedor, más la base de datos PostgreSQL y Mailpit, que recibe los correos de prueba.

**HACER:** señalar la columna `PORTS`: solo `web` y `mailpit` tienen un puerto abierto hacia la PC (se ve como `0.0.0.0:…->`).

> Elegimos un contenedor por servicio por tres motivos. Podemos actualizar uno sin tocar los demás. Si falla uno, como el de notificaciones, se puede seguir comprando. Y cada servicio usa su propio lenguaje sin mezclar dependencias.
>
> Las imágenes no llevan contraseñas: la configuración entra por variables de entorno. Ahora Vale cuenta cómo las hicimos más livianas.

---

## 3. Imágenes optimizadas — Vale (2:00)

**MOSTRAR:** `docs/punto-6-imagenes-optimizadas.md`, sección **Tamaños**. Señalar la fila **Total**.

> Las primeras imágenes funcionaban, pero pesaban mucho: mil trescientos megas entre las ocho. Las bajamos a ochocientos, un treinta y nueve por ciento menos.
>
> La técnica principal es el multi-stage, o construcción en varias etapas.

**MOSTRAR:** `repos/entradasya-auth/Dockerfile`. Señalar al nombrarlas:
- Etapa 1: línea 6, `FROM node:24-alpine AS deps`.
- Etapa 2: línea 14, `FROM alpine:3.24`.
- La copia del resultado: línea 19, `COPY --from=deps`.

> En la primera etapa usamos una imagen que tiene npm, solo para instalar las dependencias. En la segunda empezamos de una imagen limpia y copiamos únicamente el resultado. Las herramientas de construcción no llegan a la imagen final.

**MOSTRAR:** `repos/entradasya-payments/Dockerfile`, línea 13: `FROM gcr.io/distroless/static-debian12:nonroot`.

> La segunda técnica es usar bases mínimas. Los servicios de Node y Python usan Alpine, un Linux muy pequeño. Los de Go usan distroless, que no trae ni siquiera una terminal. Por eso pesan solo veintidós megas.

**MOSTRAR:** `repos/entradasya-auth/.dockerignore`. Señalar `**/node_modules` y `.env`.

> También ordenamos las capas para que Docker reutilice las dependencias cuando solo cambia el código, y usamos un `.dockerignore` para no copiar archivos que sobran, como las contraseñas locales.

**HACER:** `docker run --rm fpl3001/entradasya-auth:v4 npm` (debe fallar)

> Aquí intento ejecutar npm y falla, porque no está. Eso también es seguridad: lo que no está en la imagen, nadie lo puede aprovechar. Un dato honesto: la imagen llegó a pesar menos, pero subió un poco al instalar parches de seguridad. Preferimos eso.
>
> Todo esto se construye de forma automática, y lo explica Liz.

---

## 4. Repositorios y pipelines — Liz (2:00)

**MOSTRAR:** https://github.com/orgs/soluciones-lp/repositories. Al hablar de las ramas, abrir `entradasya-auth` y desplegar el selector de ramas.

> Cada servicio tiene su propio repositorio: son ocho. Y cada uno tiene dos ramas. En `develop` trabajamos, y `main` es la versión estable.
>
> Cada vez que alguien hace push en `develop`, se ejecuta un pipeline de GitHub Actions.

**MOSTRAR:** `repos/entradasya-auth/.github/workflows/ci.yml`, líneas 5 a 8: `on: push: branches: [develop]`. Unos segundos, y pasar a https://github.com/soluciones-lp/entradasya-auth/actions y abrir la última ejecución en verde. Señalar las cuatro cajas: `seguridad`, `ci`, `publicar` y `desplegar`.

> Tiene cuatro trabajos, uno detrás de otro. El primero, seguridad, revisa el código. El segundo construye la imagen, la arranca y comprueba que responde. El tercero la publica y la firma. El cuarto la despliega en AWS. Si uno falla, los siguientes no se ejecutan: un error detectado no llega a los usuarios.

**HACER:** en esa misma página, bajar hasta **Artifacts**. Señalar `auth-imagen`, `auth-paquete`, `auth-seguridad-codigo` y `auth-seguridad-imagen`.

> Al final, cada ejecución guarda cuatro artifacts, que son archivos para descargar: la imagen Docker, el paquete del servicio y dos reportes de seguridad. La imagen dura un día porque es la más pesada; los demás, siete.
>
> La ventaja es que nadie construye, publica ni despliega a mano. Todos los servicios pasan por el mismo proceso, siempre igual, y queda registrado quién hizo cada cambio.
>
> En ese primer trabajo están los scanners, que explica Rosa.

---

## 5. Scanners de seguridad — Rosa (1:30)

**MOSTRAR:** en la misma ejecución de `entradasya-auth`, entrar en el trabajo `seguridad`. Señalar los pasos **Semgrep**, **Gitleaks** y **Grype**. El otro Grype, el de la imagen, está en el trabajo `ci`.

> Usamos tres scanners, y cada uno mira algo distinto. Semgrep busca errores de seguridad en el código que escribimos nosotros. Grype busca fallos conocidos en lo que usamos de otros: las dependencias y la imagen terminada. Por eso se ejecuta dos veces. Y Gitleaks busca contraseñas subidas por error, incluso en commits antiguos.

**MOSTRAR:** `docs/punto-7-scanners.md`, sección **Dónde corren** (el diagrama).

> Si encuentran algo grave, el pipeline se detiene.

**MOSTRAR:** el mismo documento, sección **Qué encontraron y cómo se corrigió**. Señalar las filas de PyJWT y pgx.

> Durante el proyecto aparecieron problemas reales. El más importante fue un fallo crítico en PyJWT, la librería que valida las sesiones en los servicios de Python. También uno crítico en la conexión a la base de datos de los servicios de Go. Los corregimos actualizando las versiones y volvimos a probar la compra completa.
>
> Los scanners revisan la imagen antes de usarla. Luis explica qué pasa después.

---

## 6. Firma, Docker Compose y Falco — Luis (2:45)

**MOSTRAR:** `docs/punto-8-firma-compose-y-falco.md`, sección **1. Imágenes firmadas**, el primer diagrama.

> Este punto tiene tres partes. La primera es la firma. Queremos estar seguros de que la imagen que usamos es la que creó nuestro pipeline y de que nadie la cambió. Para eso usamos Cosign.

**HACER:** copiar del mismo documento el comando `cosign verify` y ejecutarlo en la terminal. Señalar `The cosign claims were validated`.

> Aquí la verifico desde mi máquina, y responde que la firma es válida. No usamos una clave guardada: la identidad es el propio pipeline de GitHub, así que no hay clave que se pueda robar.

**MOSTRAR:** `infra/docker/docker-compose.yml`. Señalar `web`, el único de los ocho servicios con `ports` (línea 67), y `auth` (línea 71), que no lo tiene. **No abrir el archivo `.env`**, que está en la misma carpeta.

> La segunda parte es Docker Compose. Con un solo archivo y un comando, `docker compose up`, se levanta todo el sistema: los ocho servicios, la base de datos y el correo. Los usuarios entran solo por la web; los demás servicios no tienen puertos abiertos.
>
> La tercera es Falco, que vigila los contenedores mientras corren.

**MOSTRAR:** `infra/falco/reglas-entradasya.yaml`, líneas 7 a 12. Señalar `proc.name in (sh, ash, bash, dash, zsh)`.

> Nuestros servicios nunca abren una terminal por su cuenta. Si aparece una, alguien entró. Escribimos una regla para detectarlo, y lo voy a simular.

**HACER:** en `infra/docker`, `docker compose exec auth sh`, y salir con `exit`. Esperar unos 10 segundos y mostrar las dos alertas en el panel, http://localhost:2802.

> Ahí están las alertas, con el contenedor y el comando. En resumen: los scanners revisan antes, la firma garantiza el origen y Falco vigila durante. Ahora Fernando muestra cómo llevamos todo a la nube.

---

## 7. Kubernetes en AWS: arquitectura — Fernando (2:00)

**MOSTRAR:** la portada de la web en AWS.

> Primero, en pocas palabras, qué hace el sistema. EntradasYa vende entradas de eventos: un organizador publica un evento, un cliente compra y recibe un PDF con un código QR, y un portero lo valida en la puerta. Cada entrada sirve una sola vez.

**MOSTRAR:** `docs/kubernetes.md`, sección **Arquitectura** (el diagrama).

> Docker Compose funciona en una sola máquina. Kubernetes administra los contenedores en un clúster: si uno se cae, lo repone. Lo desplegamos en Amazon EKS, con las mismas imágenes que publica el pipeline.

**HACER:** `kubectl get nodes` y `kubectl get pods -n entradasya`

**MOSTRAR:** al hablar de la base de datos, `infra/kubernetes/01-postgres.yaml`: línea 4, `kind: StatefulSet`, y línea 72, `volumeClaimTemplates`, que pide el disco.

> Este es el clúster, y estos son los once Pods en marcha. Cada servicio tiene un Deployment, que mantiene sus Pods funcionando. La base de datos usa un StatefulSet con su propio disco, para no perder los datos.

**HACER:** `kubectl get services -n entradasya`. Señalar la columna `EXTERNAL-IP`: solo `web` tiene una.

**MOSTRAR:** `infra/kubernetes/10-web.yaml`, línea 89: `type: LoadBalancer`. Después, `infra/kubernetes/03-auth.yaml`, línea 61: `type: ClusterIP`.

> Cada componente tiene un Service. Solo la web es de tipo LoadBalancer y tiene dirección pública. Todos los demás son ClusterIP: existen solo dentro del clúster. Nadie puede llegar desde Internet a la base de datos ni a los pagos.

**MOSTRAR:** `infra/kubernetes/03-auth.yaml`, línea 33: `secretKeyRef`. Solo aparece el nombre de la contraseña, no su valor.

> Las contraseñas están en un Secret, no en los archivos. Ruben muestra la aplicación funcionando.

---

## 8. Kubernetes en AWS: la aplicación funcionando — Ruben (1:30)

**MOSTRAR:** la web con la dirección pública de AWS. Las cuentas y el evento ya están creados.

> Esta es la dirección pública que nos dio AWS. Entro como cliente y compro una entrada.

**HACER:** abrir el evento, elegir el sector General y comprar con la tarjeta `4111 1111 1111 1111`, vencimiento `12/28` y CVV `123`. Dejar visible el código de la entrada, que empieza por `EY-`.

> La compra quedó pagada y aquí está la entrada, con su código. Ahora entro como portero y la valido.

**HACER:** escribir el código dos veces (ventana de incógnito con la sesión del portero ya iniciada).

> La primera vez, ingreso permitido. La segunda, rechazado: ya fue utilizada.
>
> Y por último, borro un Pod a propósito.

**HACER:** `kubectl delete pod -l app=auth -n entradasya` y después `kubectl get pods -n entradasya`. Señalar la fila de `auth`: tiene otro nombre y pocos segundos en `AGE`.

> Kubernetes ya creó otro para reemplazarlo, sin que hagamos nada.

---

## 9. Cierre — Fernando (0:15)

**MOSTRAR:** la portada de la web en AWS.

> Así llevamos EntradasYa del código a la nube: imágenes livianas, revisadas, firmadas y desplegadas en Kubernetes. Gracias.

---

# Preparación

## Antes de grabar

- [ ] **El día anterior o el mismo día:** con el clúster de AWS **ya encendido y activado**, relanzar el pipeline de `entradasya-auth` (Actions → CI auth → Run workflow, rama `develop`). Así se ven los 4 artifacts y el trabajo `desplegar` actualizando AWS. El artifact de la imagen dura 1 día.
- [ ] **Rosa:** los tres servidores web levantados y la página cambiada (pasos 1 a 4 de `practicas/servidor-web-docker.md`).
- [ ] **Ruben:** EntradasYa levantada con Compose, en `infra/docker`.
- [ ] **Vale:** la imagen `fpl3001/entradasya-auth:v4` en la PC donde se graba.
- [ ] **Luis:** sesión en `ghcr.io` renovada (`docker login ghcr.io`), `cosign verify` probado y el panel de Falco encendido.
- [ ] **Fernando:** clúster de AWS encendido al menos una hora antes, con todos los pasos de `infra/kubernetes/aws/encender-y-apagar.md`, incluido `activar-despliegue.sh`.
- [ ] **En la web de AWS:** cargar las tres cuentas y el evento con `bash infra/kubernetes/datos-de-prueba.sh`. La base empieza vacía.
- [ ] Ensayar todo una vez con cronómetro.

## Consejos

- **Graben cada parte por separado** y únanlas al final. Si alguien se equivoca, repite solo la suya.
- Graben primero las partes 7 y 8, y borren el clúster apenas revisen esa grabación: cuesta dinero mientras está encendido.
- Agranden la letra de la terminal y cierren notificaciones y pestañas personales.
- **No muestren** el archivo `.env`, tokens ni contraseñas. En VS Code, cierren el panel de archivos y las pestañas que no se usan.
- Corten en la edición las esperas, como las de los comandos lentos.
- Cada archivo se muestra unos segundos, solo la parte indicada. No hace falta leerlo en voz alta.
- Si el total se pasa de 15 minutos, recorten primero la demostración de npm (parte 3) y la explicación de Compose (parte 6).

## Preguntas que puede hacer el docente

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué un contenedor por servicio y no todos en uno? | Para actualizarlos y reiniciarlos por separado, y para que un fallo no tumbe a los demás |
| ¿Qué diferencia hay entre Deployment y StatefulSet? | El Deployment es para servicios que no guardan datos. El StatefulSet conserva el nombre y el disco de cada Pod |
| ¿Por qué no usaron RabbitMQ? | Nuestros servicios se comunican por HTTP; no usamos colas |
| ¿Qué pasa si se borra el Pod de la base de datos? | Kubernetes crea otro y le conecta el mismo disco. Los datos siguen |
| ¿Cómo llega un cambio a producción? | Con un push a `develop`. Si pasa los scanners, las pruebas y la firma, el pipeline lo pone en AWS. Si la versión nueva no arranca, vuelve a la anterior |
| ¿Guardan claves de AWS en GitHub? | No. El pipeline demuestra quién es y AWS le da un permiso temporal, que solo sirve para actualizar los servicios |
| ¿Falco bloquea el ataque? | No. Detecta y avisa |
| ¿Por qué la web no tiene HTTPS? | Necesita un dominio y un certificado. Es la siguiente mejora, y haría funcionar la cámara del check-in en la nube |
| ¿Qué mejorarían para un sistema real? | HTTPS, varias máquinas en el clúster y una base de datos administrada con respaldos |
