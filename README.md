# EntradasYa

Plataforma para vender entradas de eventos, dividida en 8 microservicios.

**Cómo se despliega hoy:** en **Kubernetes, en la nube (Amazon EKS)**. Empieza por
[docs/kubernetes.md](docs/kubernetes.md).

| Etapa | Cómo corre | Estado |
|---|---|---|
| Versión 1 | Sin contenedores, en un servidor Ubuntu | Histórica: ya no se usa |
| Docker | Un contenedor por servicio, con Docker Compose | Para probar en una PC |
| **Kubernetes** | **Clúster en AWS. Cada push que pasa los controles se despliega solo** | **Es el despliegue actual** |

## Dónde está cada cosa

El código de cada servicio está en su propio repositorio:
[web](https://github.com/soluciones-lp/entradasya-web),
[auth](https://github.com/soluciones-lp/entradasya-auth),
[events](https://github.com/soluciones-lp/entradasya-events),
[orders](https://github.com/soluciones-lp/entradasya-orders),
[payments](https://github.com/soluciones-lp/entradasya-payments),
[tickets](https://github.com/soluciones-lp/entradasya-tickets),
[notifications](https://github.com/soluciones-lp/entradasya-notifications) y
[checkin](https://github.com/soluciones-lp/entradasya-checkin).

En este repositorio está lo que comparten:

| Carpeta | Qué contiene |
|---|---|
| [docs/](docs/README.md) | Un documento explicativo por cada punto de la lista de tareas |
| [contratos/](contratos/README.md) | Cómo se comunican los servicios |
| [infra/kubernetes/](infra/kubernetes/README.md) | **Desplegar en Kubernetes** (el despliegue actual) |
| [infra/docker/](infra/docker/README.md) | Levantar todo con Docker Compose |
| [infra/falco/](infra/falco/README.md) | Vigilancia de los contenedores |
| [dev/](dev/README.md) | Levantar todo en Windows para programar |
| [practicas/](practicas/servidor-web-docker.md) | Servidor web solo con comandos de Docker |
| [bitacora/](bitacora/README.md) | Problemas encontrados y sus soluciones |
| [infra/ubuntu/](infra/ubuntu/README.md) | Histórico: instalación de la versión 1 sin contenedores |

------------------------------------------------------------------------

## Documento de requerimientos del proyecto de clase

-   **Materia / módulo:** Contenedores
-   **Versión del documento:** 1.0
-   **Alcance:** Versión 1 del sistema: servicios comunicados por REST,
    sin contenedores.

> Este documento describe la **versión 1**. Por eso habla de un servidor Ubuntu y deja
> fuera los contenedores y Kubernetes, que se agregaron en las etapas siguientes.

## 1. Descripción general

EntradasYa es una plataforma para vender entradas de eventos como
conciertos, partidos, ferias o charlas.

Los organizadores publican sus eventos con sectores, precios y cupos.
Los clientes compran sus entradas y reciben por correo un PDF con un
código QR. El día del evento, el personal de puerta escanea ese QR para
registrar el ingreso, y cada entrada solo puede usarse una vez.

El sistema está dividido en 8 servicios independientes. Cada servicio
tiene su propio código y su propia base de datos, y se comunica con los
demás únicamente por HTTP/JSON. Este mismo sistema se irá ampliando a lo
largo del módulo.

## 2. Usuarios del sistema

  -----------------------------------------------------------------------
  Usuario                             Qué puede hacer
  ----------------------------------- -----------------------------------
  Cliente                             Registrarse, ver la cartelera,
                                      comprar entradas, recibir el correo
                                      de confirmación y descargar sus
                                      entradas.

  Organizador                         Crear y publicar eventos, definir
                                      sectores con precio y cupo, y ver
                                      ventas e ingresos de sus eventos.

  Portero                             Escanear o escribir el código de
                                      una entrada y registrar el ingreso
                                      al evento.
  -----------------------------------------------------------------------

## 3. Arquitectura general

Todos los usuarios entran por Nginx, que sirve la aplicación web y
reenvía cada petición al servicio que corresponde. En la versión 1 todo
se instala a mano en un solo servidor Ubuntu.

### Componentes de la arquitectura

**Usuarios** - Cliente - Organizador - Portero

**Entrada** - Nginx: gateway y servidor web.

**Servicios de aplicación (REST)**

  Servicio        Tecnología sugerida
  --------------- ---------------------
  web             React
  auth            Node.js
  events          Python
  orders          .NET 8
  payments        Go
  tickets         Python
  notifications   Node.js
  checkin         Go

**Datos y soporte** - PostgreSQL: una base de datos por servicio. -
Mailpit: correo de prueba. - Carpeta local: almacenamiento de los PDF de
las entradas.

*Figura 1 (página 2):* la arquitectura muestra a los tres tipos de
usuario entrando por Nginx. Nginx dirige las solicitudes a los servicios
REST. PostgreSQL, Mailpit y la carpeta local funcionan como
infraestructura de apoyo.

## 4. Descripción de los servicios

La tecnología indicada para cada servicio es una sugerencia. Se usan
varios lenguajes a propósito, porque más adelante cada uno requerirá una
forma distinta de empaquetarse y desplegarse.

### 4.1. `web` (React + Vite)

Es la interfaz única para los tres tipos de usuario.

-   **Cliente:** registro e inicio de sesión, cartelera, detalle del
    evento, compra, mis compras y mis entradas.
-   **Organizador:** crear y editar eventos, y ver ventas e ingresos por
    evento.
-   **Portero:** pantalla para escanear o escribir el código, que
    muestra claramente si el ingreso se permite o se rechaza.

**Datos que guarda:** ninguno. Muestra la información de los demás
servicios.\
**Se comunica con:** todos los servicios, siempre a través de Nginx.

### 4.2. `auth` (Node.js)

Gestiona los usuarios y el acceso al sistema.

-   Registro de usuarios con nombre, correo y contraseña.
-   Inicio de sesión que entrega un token (JWT) con el id y el rol del
    usuario.
-   Roles disponibles: cliente, organizador y portero.
-   Las contraseñas se guardan cifradas, nunca en texto plano.
-   Los demás servicios validan el token por su cuenta, sin llamar a
    `auth` en cada petición.

**Datos que guarda:** usuarios y roles.\
**Se comunica con:** ningún servicio. Los demás confían en el token que
emite.

### 4.3. `events` (Python, FastAPI)

Administra el catálogo de eventos y los cupos.

-   El organizador crea eventos con nombre, fecha, lugar, imagen y
    descripción.
-   Cada evento tiene sectores (por ejemplo General, Preferencia y VIP)
    con su precio y cupo.
-   Los eventos pueden estar en borrador, publicados o cancelados. Solo
    los publicados aparecen en la cartelera.
-   Reserva y libera cupos cuando `orders` lo solicita.
-   Nunca se vende más que el cupo disponible.

**Datos que guarda:** eventos, sectores y cupos disponibles.\
**Se comunica con:** ningún servicio. Solo responde solicitudes.

### 4.4. `orders` (Node.js)

Gestiona las compras y coordina a los demás servicios durante el
proceso.

-   Recibe la compra: evento, sector y cantidad de entradas (máximo 6
    por compra).
-   Llama, en orden, a `events`, `payments`, `tickets` y
    `notifications`.
-   Estados de una orden: pendiente, pagada, rechazada o cancelada.
-   Si el pago es rechazado, pide a `events` que libere los cupos.
-   Si el envío del correo falla, la compra sigue siendo válida.
-   Permite al cliente ver el historial de sus compras.

**Datos que guarda:** órdenes y su estado.\
**Se comunica con:** `events`, `payments`, `tickets` y `notifications`.

### 4.5. `payments` (Go)

Simula una pasarela de pago. No se utiliza dinero real.

-   Aprueba o rechaza cada pago según una regla fija; por ejemplo, una
    tarjeta terminada en 0000 se rechaza.
-   No cobra dos veces la misma orden, aunque reciba la solicitud
    repetida.
-   Registra cada transacción con monto, fecha y resultado.
-   Es un servicio interno: solo `orders` puede llamarlo.

**Datos que guarda:** transacciones de pago.\
**Se comunica con:** ningún servicio. Solo responde a `orders`.

### 4.6. `tickets` (Python)

Genera y valida las entradas.

-   Genera una entrada por cada asiento comprado, con un código único.
-   Crea un PDF por entrada con los datos del evento y el código QR.
-   Guarda los PDF en una carpeta local del servidor.
-   Permite al cliente descargar sus entradas.
-   Informa si un código existe, a qué evento pertenece y si es válido.

**Datos que guarda:** entradas emitidas (en la base de datos) y archivos
PDF (en la carpeta).\
**Se comunica con:** ningún servicio. Responde a `orders` y a `checkin`.

### 4.7. `notifications` (Node.js)

Envía los correos electrónicos del sistema.

-   Envía el correo de confirmación de compra con el enlace a las
    entradas.
-   Opcionalmente, envía un correo de bienvenida al registrarse.
-   En la versión 1, los correos se envían a Mailpit, que los muestra en
    su propia página web sin enviarlos de verdad.
-   Es un servicio interno.

**Datos que guarda:** ninguno. Solo deja registro en sus logs.\
**Se comunica con:** Mailpit (SMTP).

### 4.8. `checkin` (Go)

Controla el ingreso de las personas a los eventos.

-   Recibe el código escaneado por el portero y el evento en el que está
    trabajando.
-   Pide a `tickets` que valide el código.
-   Registra el ingreso con fecha, hora y portero.
-   Rechaza el ingreso indicando el motivo: código inválido, entrada de
    otro evento o entrada ya utilizada (con la hora del primer ingreso).
-   Muestra cuántas personas ingresaron a cada evento.

**Datos que guarda:** ingresos registrados.\
**Se comunica con:** `tickets`.

## 5. Flujo de compra

1.  El cliente elige evento, sector y cantidad, y confirma la compra. La
    petición pasa por Nginx y llega a `orders`, que crea la orden en
    estado pendiente.
2.  `orders` pide a `events` que reserve los cupos. Si no hay cupo
    suficiente, la compra termina con el mensaje **"Agotado"**.
3.  `orders` pide a `payments` que realice el cobro. Si el pago es
    rechazado, `orders` pide a `events` que libere los cupos y marca la
    orden como rechazada. Si es aprobado, la orden pasa a pagada.
4.  `orders` pide a `tickets` que genere las entradas. `tickets` crea
    los PDF con QR y los guarda en la carpeta local.
5.  `orders` pide a `notifications` que envíe el correo de confirmación,
    que puede verse en Mailpit. Desde ese momento el cliente puede
    descargar sus entradas desde la web.

*Figura 2 (página 5):* el diagrama representa el recorrido desde el
cliente y Nginx hacia `orders`, que coordina la reserva de cupos
(`events`), el cobro (`payments`), la generación de PDF y QR (`tickets`)
y el correo (`notifications`/Mailpit).

## 6. Flujo de ingreso al evento

1.  El portero escanea el QR, o escribe el código, desde la pantalla de
    portero de la web.
2.  `checkin` consulta a `tickets` si el código existe, si corresponde a
    este evento y si la entrada está pagada.
3.  Si la entrada es válida y no fue usada antes, `checkin` registra el
    ingreso en su base de datos.
4.  El portero ve el resultado en pantalla: ingreso permitido, o
    rechazado con el motivo.

*Figura 3 (página 5):* el portero envía el código a través de Nginx
hacia `checkin`. Este consulta a `tickets` para validar el código y
registra el resultado en PostgreSQL (`checkin_db`).

## 7. Infraestructura de apoyo

  -----------------------------------------------------------------------
  Componente                          Uso
  ----------------------------------- -----------------------------------
  Nginx                               Única puerta de entrada. Sirve la
                                      web y reenvía cada ruta al servicio
                                      que corresponde. `payments` y
                                      `notifications` no se exponen hacia
                                      afuera.

  PostgreSQL                          Un solo servidor de base de datos
                                      con una base por servicio:
                                      `auth_db`, `events_db`,
                                      `orders_db`, `payments_db`,
                                      `tickets_db` y `checkin_db`. Cada
                                      servicio usa su propio usuario de
                                      base de datos.

  Mailpit                             Servidor de correo de pruebas.
                                      Recibe los correos y los muestra en
                                      una página web; no envía nada real.

  Carpeta local                       Ubicación en el servidor donde
                                      `tickets` guarda los PDF generados.
  -----------------------------------------------------------------------

## 8. Requerimientos técnicos generales

Todos los servicios deben cumplir lo siguiente:

1.  Toda la configuración (puertos, conexión a la base de datos,
    direcciones de otros servicios y secretos) se lee de variables de
    entorno. No se escribe nada de esto en el código.
2.  Cada servicio tiene su propia base de datos y nunca lee la de otro.
    Si necesita un dato de otro servicio, lo solicita por HTTP.
3.  La comunicación entre servicios es únicamente HTTP con JSON.
4.  Toda llamada a otro servicio tiene un tiempo máximo de espera.
5.  Cada servicio ofrece un chequeo de salud que indica si está
    funcionando y si puede atender solicitudes (por ejemplo, si tiene
    conexión a su base de datos).
6.  Los logs se escriben en la consola e incluyen fecha, nivel y
    mensaje.
7.  Cada servicio tiene un README con los requisitos, las variables de
    entorno y los pasos para ejecutarlo.

Durante el desarrollo y el despliegue, cada grupo debe llevar una
bitácora con los problemas de instalación, versiones o despliegue que
encuentre.

## 9. Fuera del alcance de la versión 1

Los siguientes elementos no forman parte de esta versión y se
incorporarán en etapas posteriores del módulo:

-   Contenedores (Docker).
-   Colas de mensajes (RabbitMQ).
-   Caché (Redis).
-   Almacenamiento de objetos (MinIO o S3).
-   Kubernetes y despliegue en la nube (Azure y AWS).
-   Pagos reales y envío real de correos.

## 10. Organización por grupos

    Grupo Servicio          Tecnología sugerida
  ------- ----------------- -----------------------------
        1 `web`             React + Vite
        2 `auth`            Node.js (Express o NestJS)
        3 `events`          Python (FastAPI)
        4 `orders`          .NET 8 (o Java Spring Boot)
        5 `payments`        Go
        6 `tickets`         Python
        7 `notifications`   Node.js
        8 `checkin`         Go

Cada grupo es responsable de un servicio y debe respetar los acuerdos de
comunicación entre servicios definidos en clase.

## 11. Criterios de aceptación

La versión 1 se considera terminada cuando se cumple lo siguiente:

1.  Cada servicio se ejecuta en local siguiendo únicamente su README, y
    su chequeo de salud responde correctamente.
2.  El flujo completo funciona de principio a fin: registro, compra,
    pago, generación del PDF con QR, correo en Mailpit e ingreso al
    evento. Un segundo escaneo del mismo código es rechazado.
3.  Se manejan los casos de error: un evento agotado no permite comprar,
    un pago rechazado libera los cupos y la compra se completa aunque
    `notifications` esté apagado.
4.  Cada servicio está desplegado en el servidor Ubuntu mediante un
    pipeline escrito por el grupo, y cada cambio en la rama principal
    actualiza el servicio en el servidor.
