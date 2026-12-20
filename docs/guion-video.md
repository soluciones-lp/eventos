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

El orden no sigue la numeración de la lista: va de lo más simple a la nube, para que se entienda como una historia.

---

## 1. Saludo y servidor web con comandos de Docker — Rosa (1:30)

**MOSTRAR:** la terminal con los tres contenedores ya levantados, y las páginas http://localhost:8181 y http://localhost:8182.

> Buenas. Somos Rosa, Ruben, Vale, Liz, Luis y Fernando, y vamos a mostrar cómo llevamos nuestro proyecto, EntradasYa, desde un contenedor en nuestra máquina hasta un clúster en la nube.
>
> Empezamos por lo básico: levantar un servidor web solo con comandos, sin Dockerfile.
>
> Levantamos tres: Nginx, Apache y Tomcat. Este es el comando de Nginx.

**MOSTRAR:** `docker run -d --name web-nginx --network red-web -p 8181:80 -v datos-web:/usr/share/nginx/html nginx:1.30-alpine`

> Tiene tres partes importantes. Con `-p` mapeamos los puertos: el 8181 de mi máquina lleva al 80 del contenedor. Con `--network` lo conectamos a una red propia, donde los contenedores se encuentran por su nombre. Y con `-v` usamos un volumen, que guarda la página fuera del contenedor.
>
> Por eso los tres servidores muestran la misma página: leen el mismo volumen. Y si borro un contenedor y lo creo de nuevo, la página sigue ahí.

**HACER:** recargar las dos páginas.

> Con esa base, Ruben explica cómo empaquetamos nuestros propios servicios.

---

## 2. Una imagen por servicio — Ruben (1:30)

**MOSTRAR:** un `Dockerfile`, y después la terminal en `infra/docker` con `docker compose ps`.

> Nuestro proyecto tiene ocho microservicios: la web, la autenticación, los eventos, las órdenes, los pagos, las entradas, las notificaciones y el check-in. Para cada uno escribimos un Dockerfile, que es la receta para construir su imagen. La imagen es el paquete con el programa y todo lo que necesita. El contenedor es esa imagen en ejecución.
>
> Aquí se ven corriendo: ocho servicios, cada uno en su propio contenedor, más la base de datos PostgreSQL y Mailpit, que recibe los correos de prueba.

**HACER:** señalar la columna de puertos.

> Elegimos un contenedor por servicio por tres motivos. Podemos actualizar uno sin tocar los demás. Si falla uno, como el de notificaciones, se puede seguir comprando. Y cada servicio usa su propio lenguaje sin mezclar dependencias.
>
> Las imágenes no llevan contraseñas: la configuración entra por variables de entorno. Ahora Vale cuenta cómo las hicimos más livianas.

---

## 3. Imágenes optimizadas — Vale (2:00)

**MOSTRAR:** la tabla de tamaños de `docs/punto-6-imagenes-optimizadas.md`.

> Las primeras imágenes funcionaban, pero pesaban mucho: mil trescientos megas entre las ocho. Las bajamos a ochocientos, un treinta y nueve por ciento menos.
>
> La técnica principal es el multi-stage, o construcción en varias etapas.

**MOSTRAR:** el `Dockerfile` de auth, con las dos etapas.

> En la primera etapa usamos una imagen que tiene npm, solo para instalar las dependencias. En la segunda empezamos de una imagen limpia y copiamos únicamente el resultado. Las herramientas de construcción no llegan a la imagen final.
>
> La segunda técnica es usar bases mínimas. Los servicios de Node y Python usan Alpine, un Linux muy pequeño. Los de Go usan distroless, que no trae ni siquiera una terminal. Por eso pesan solo veintidós megas.
>
> También ordenamos las capas para que Docker reutilice las dependencias cuando solo cambia el código, y usamos un `.dockerignore` para no copiar archivos que sobran, como las contraseñas locales.

**HACER:** `docker run --rm fpl3001/entradasya-auth:v4 npm` (debe fallar)

> Aquí intento ejecutar npm y falla, porque no está. Eso también es seguridad: lo que no está en la imagen, nadie lo puede aprovechar. Un dato honesto: la imagen llegó a pesar menos, pero subió un poco al instalar parches de seguridad. Preferimos eso.
>
> Todo esto se construye de forma automática, y lo explica Liz.

---

## 4. Repositorios y pipelines — Liz (2:00)

**MOSTRAR:** la lista de repositorios de la organización `soluciones-lp`.

> Cada servicio tiene su propio repositorio: son ocho. Y cada uno tiene dos ramas. En `develop` trabajamos, y `main` es la versión estable.
>
> Cada vez que alguien hace push en `develop`, se ejecuta un pipeline de GitHub Actions.

**MOSTRAR:** la pestaña Actions de `entradasya-auth` y la última ejecución.

> Tiene tres trabajos, uno detrás de otro. El primero, seguridad, revisa el código. El segundo construye la imagen, la arranca y comprueba que responde. El tercero la publica y la firma. Si uno falla, los siguientes no se ejecutan: un error no llega a publicarse.

**HACER:** bajar hasta Artifacts.

> Al final, cada ejecución guarda cuatro artifacts, que son archivos para descargar: la imagen Docker, el paquete del servicio y dos reportes de seguridad. La imagen dura un día porque es la más pesada; los demás, siete.
>
> La ventaja es que nadie construye ni publica a mano. Todos los servicios pasan por el mismo proceso, siempre igual, y queda registrado quién hizo cada cambio.
>
> En ese primer trabajo están los scanners, que explica Rosa.

---

## 5. Scanners de seguridad — Rosa (1:30)

**MOSTRAR:** el trabajo `seguridad` de una ejecución, con sus pasos.

> Usamos tres scanners, y cada uno mira algo distinto. Semgrep busca errores de seguridad en el código que escribimos nosotros. Grype busca fallos conocidos en lo que usamos de otros: las dependencias y la imagen terminada. Por eso se ejecuta dos veces. Y Gitleaks busca contraseñas subidas por error, incluso en commits antiguos.
>
> Si encuentran algo grave, el pipeline se detiene.

**MOSTRAR:** la tabla de hallazgos de `docs/punto-7-scanners.md`.

> Durante el proyecto aparecieron problemas reales. El más importante fue un fallo crítico en PyJWT, la librería que valida las sesiones en los servicios de Python. También uno crítico en la conexión a la base de datos de los servicios de Go. Los corregimos actualizando las versiones y volvimos a probar la compra completa.
>
> Los scanners revisan la imagen antes de usarla. Luis explica qué pasa después.

---

## 6. Firma, Docker Compose y Falco — Luis (2:45)

**MOSTRAR:** la terminal.

> Este punto tiene tres partes. La primera es la firma. Queremos estar seguros de que la imagen que usamos es la que creó nuestro pipeline y de que nadie la cambió. Para eso usamos Cosign.

**HACER:** el `cosign verify` de `entradasya-auth` (comando en `docs/punto-8-firma-compose-y-falco.md`).

> Aquí la verifico desde mi máquina, y responde que la firma es válida. No usamos una clave guardada: la identidad es el propio pipeline de GitHub, así que no hay clave que se pueda robar.
>
> La segunda parte es Docker Compose. Con un solo archivo y un comando, `docker compose up`, se levanta todo el sistema: los ocho servicios, la base de datos y el correo. Los usuarios entran solo por la web; los demás servicios no tienen puertos abiertos.
>
> La tercera es Falco, que vigila los contenedores mientras corren.

**MOSTRAR:** el panel http://localhost:2802.

> Nuestros servicios nunca abren una terminal por su cuenta. Si aparece una, alguien entró. Escribimos una regla para detectarlo, y lo voy a simular.

**HACER:** en `infra/docker`, `docker compose exec auth sh`, y salir con `exit`. Esperar unos 10 segundos y mostrar las alertas.

> Ahí están las alertas, con el contenedor y el comando. En resumen: los scanners revisan antes, la firma garantiza el origen y Falco vigila durante. Ahora Fernando muestra cómo llevamos todo a la nube.

---

## 7. Kubernetes en AWS: arquitectura — Fernando (2:00)

**MOSTRAR:** la portada de la web en AWS.

> Primero, en pocas palabras, qué hace el sistema. EntradasYa vende entradas de eventos: un organizador publica un evento, un cliente compra y recibe un PDF con un código QR, y un portero lo valida en la puerta. Cada entrada sirve una sola vez.

**MOSTRAR:** el diagrama de `docs/kubernetes.md`.

> Docker Compose funciona en una sola máquina. Kubernetes administra los contenedores en un clúster: si uno se cae, lo repone. Lo desplegamos en Amazon EKS, con las mismas imágenes que publica el pipeline.

**HACER:** `kubectl get nodes` y `kubectl get pods -n entradasya`

> Este es el clúster, y estos son los once Pods en marcha. Cada servicio tiene un Deployment, que mantiene sus Pods funcionando. La base de datos usa un StatefulSet con su propio disco, para no perder los datos.

**HACER:** `kubectl get services -n entradasya`

> Cada componente tiene un Service. Solo la web es de tipo LoadBalancer y tiene dirección pública. Todos los demás son ClusterIP: existen solo dentro del clúster. Nadie puede llegar desde Internet a la base de datos ni a los pagos.
>
> Las contraseñas están en un Secret, no en los archivos. Ruben muestra la aplicación funcionando.

---

## 8. Kubernetes en AWS: la aplicación funcionando — Ruben (1:30)

**MOSTRAR:** la web con la dirección pública de AWS. Las cuentas y el evento ya están creados.

> Esta es la dirección pública que nos dio AWS. Entro como cliente y compro una entrada.

**HACER:** comprar con la tarjeta `4111 1111 1111 1111`.

> La compra quedó pagada y aquí está la entrada, con su código. Ahora entro como portero y la valido.

**HACER:** escribir el código dos veces (ventana de incógnito con la sesión del portero ya iniciada).

> La primera vez, ingreso permitido. La segunda, rechazado: ya fue utilizada.
>
> Y por último, borro un Pod a propósito.

**HACER:** `kubectl delete pod -l app=auth -n entradasya` y `kubectl get pods -n entradasya`

> Kubernetes ya creó otro para reemplazarlo, sin que hagamos nada.

---

## 9. Cierre — Fernando (0:15)

> Así llevamos EntradasYa del código a la nube: imágenes livianas, revisadas, firmadas y desplegadas en Kubernetes. Gracias.

---

# Preparación

## Antes de grabar

- [ ] **El día anterior o el mismo día:** relanzar el pipeline de `entradasya-auth` (Actions → CI auth → Run workflow), para que se vean los 4 artifacts. El de la imagen dura 1 día.
- [ ] **Rosa:** los tres servidores web levantados y la página cambiada (pasos 1 a 4 de `practicas/servidor-web-docker.md`).
- [ ] **Ruben:** EntradasYa levantada con Compose, en `infra/docker`.
- [ ] **Vale:** la imagen `fpl3001/entradasya-auth:v4` en la PC donde se graba.
- [ ] **Luis:** sesión en `ghcr.io` renovada (`docker login ghcr.io`), `cosign verify` probado y el panel de Falco encendido.
- [ ] **Fernando:** clúster de AWS encendido al menos una hora antes (`infra/kubernetes/aws/encender-y-apagar.md`).
- [ ] **En la web de AWS:** crear las tres cuentas y un evento publicado. La base empieza vacía.
- [ ] Ensayar todo una vez con cronómetro.

## Consejos

- **Graben cada parte por separado** y únanlas al final. Si alguien se equivoca, repite solo la suya.
- Graben primero las partes 7 y 8, y borren el clúster apenas revisen esa grabación: cuesta dinero mientras está encendido.
- Agranden la letra de la terminal y cierren notificaciones y pestañas personales.
- **No muestren** el archivo `.env`, tokens ni contraseñas.
- Corten en la edición las esperas, como las de los comandos lentos.
- Si el total se pasa de 15 minutos, recorten primero la demostración de npm (parte 3) y la explicación de Compose (parte 6).

## Preguntas que puede hacer el docente

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué un contenedor por servicio y no todos en uno? | Para actualizarlos y reiniciarlos por separado, y para que un fallo no tumbe a los demás |
| ¿Qué diferencia hay entre Deployment y StatefulSet? | El Deployment es para servicios que no guardan datos. El StatefulSet conserva el nombre y el disco de cada Pod |
| ¿Por qué no usaron RabbitMQ? | Nuestros servicios se comunican por HTTP; no usamos colas |
| ¿Qué pasa si se borra el Pod de la base de datos? | Kubernetes crea otro y le conecta el mismo disco. Los datos siguen |
| ¿Falco bloquea el ataque? | No. Detecta y avisa |
| ¿Por qué la web no tiene HTTPS? | Necesita un dominio y un certificado. Es la siguiente mejora, y haría funcionar la cámara del check-in en la nube |
| ¿Qué mejorarían para un sistema real? | HTTPS, varias máquinas en el clúster y una base de datos administrada con respaldos |
