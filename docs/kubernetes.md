# Trabajo final. EntradasYa en Kubernetes

**Qué se pidió:** desplegar el proyecto del equipo en un clúster de Kubernetes en la nube, usando Deployments y Services, con los servicios internos protegidos y solo el frontend accesible desde Internet.

**Resultado:** los 8 servicios, PostgreSQL y Mailpit funcionando en Amazon EKS, con una dirección pública para la web. Los archivos están en [infra/kubernetes/](../infra/kubernetes/README.md).

## De Docker Compose a Kubernetes

Docker Compose ([punto 8](punto-8-firma-compose-y-falco.md)) levanta los contenedores en una sola máquina. Kubernetes los administra en un clúster: si un contenedor se cae, lo repone; si hace falta, crea más copias.

Se usan las mismas imágenes firmadas que publican los pipelines. Kubernetes no compila nada: las descarga de GitHub Packages.

## Arquitectura

```mermaid
flowchart LR
  U([Usuarios]) -->|Internet| LB[Balanceador de AWS]
  subgraph K["Clúster de Kubernetes"]
    W["web (2 copias)"]
    W --> A[auth]
    W --> E[events]
    W --> O[orders]
    W --> T[tickets]
    W --> C[checkin]
    O --> E
    O --> P[payments]
    O --> T
    O --> N[notifications]
    C --> T
    N --> M[mailpit]
    DB[("PostgreSQL<br/>con disco propio")]
  end
  LB --> W
```

`auth`, `events`, `orders`, `payments`, `tickets` y `checkin` guardan sus datos en PostgreSQL, cada uno en su propia base.

| Componente | Recurso | Service | ¿Público? |
|---|---|---|---|
| web | Deployment, 2 réplicas | `LoadBalancer` | **Sí** |
| auth, events, orders, payments, tickets, notifications, checkin | Deployment | `ClusterIP` | No |
| PostgreSQL | StatefulSet con disco | `ClusterIP` | No |
| Mailpit | Deployment | `ClusterIP` | No |

## Cómo se cumple cada requisito

| Requisito de la guía | Cómo se resolvió |
|---|---|
| Imágenes en un registro | Las 8 están en GitHub Packages, firmadas. Cada archivo indica la versión exacta por su commit |
| Deployments, no Pods sueltos | Un Deployment por servicio y un StatefulSet para la base de datos |
| Services | Uno por componente. Los servicios se llaman por su nombre, por ejemplo `http://events:3002` |
| Variables de entorno y credenciales | La configuración está en los archivos; las contraseñas, en un Secret con valores al azar |
| Recursos | Cada contenedor tiene CPU y memoria reservadas y un máximo |
| Probes | Las tres: arranque, disponibilidad y funcionamiento |
| Persistencia | Un disco para PostgreSQL y otro para los PDF de las entradas |
| Clúster en la nube | Amazon EKS, creado con `eksctl` desde un archivo |

## Diferencias con el ejemplo de clase

- **La base de datos tiene disco.** El StatefulSet del ejemplo no lo define, así que perdería los datos al recrear el Pod.
- **Las contraseñas no están en el YAML.** El script [preparar.sh](../infra/kubernetes/preparar.sh) las crea dentro del clúster.
- **La comprobación de funcionamiento no usa `/health`.** Nuestro `/health` también revisa la conexión con PostgreSQL. Si decidiera los reinicios, una caída de la base de datos reiniciaría todos los servicios sin arreglar nada. Solo decide si un Pod recibe peticiones.
- **No usamos RabbitMQ.** Los servicios de EntradasYa se comunican por HTTP, no por colas.

## Problemas que resolvimos

| Problema | Causa | Solución |
|---|---|---|
| El Nginx de la imagen `web` no servía en Kubernetes | Usa el DNS interno de Docker, que en el clúster no existe | Un ConfigMap reemplaza su configuración sin cambiar la imagen |
| El clúster no conseguía arrancar sus máquinas | El plan gratuito de AWS no permite el tipo `t3.medium` | Usar `m7i-flex.large`, que sí está incluido |
| Los discos necesitaban un tipo por defecto | EKS no trae uno | Se añadió [disco.yaml](../infra/kubernetes/aws/disco.yaml) |

## Pruebas realizadas en AWS

Desde Internet, con la dirección pública:

| Prueba | Resultado |
|---|---|
| Registrar organizador, cliente y portero | Correcto |
| Crear y publicar un evento | Correcto |
| Pagar con una tarjeta rechazada | Se rechaza y los cupos se devuelven |
| Comprar 2 entradas | Compra pagada, PDF con QR y correo enviado |
| Comprar más entradas de las que quedan | "Agotado" |
| Validar una entrada dos veces | La primera se permite; la segunda se rechaza |
| Llamar a una ruta interna desde fuera | No encontrada (404) |
| Borrar todos los Pods | Kubernetes los repone; no se pierden la cuenta, la entrada ni el PDF |

## Cómo comprobarlo

Con el clúster creado ([guía de AWS](../infra/kubernetes/aws/README.md)) y la aplicación desplegada ([guía general](../infra/kubernetes/README.md)):

```bash
kubectl get nodes                               # la máquina del clúster
kubectl get pods -n entradasya                  # 11 Pods en Running
kubectl get services -n entradasya              # solo web tiene EXTERNAL-IP
kubectl delete pod -l app=auth -n entradasya    # Kubernetes crea otro
```

El clúster cuesta dinero mientras existe, así que se crea para la demostración y después se borra. Los archivos permiten volver a crearlo.

## Límites

- **La web va por HTTP, sin cifrar.** Por eso la cámara del check-in no funciona con la dirección pública: los navegadores la exigen con HTTPS. El portero escribe el código.
- **Hay una sola máquina y una sola copia de PostgreSQL.** Alcanza para la demostración. Un sistema real necesitaría varias máquinas y una base de datos administrada, con respaldos.
