# Documentos por punto

Un documento por cada punto de la lista de tareas de EntradasYa y otro del trabajo final de Kubernetes. Todos responden a lo mismo: qué se pidió, qué se hizo, cómo funciona y cómo comprobarlo.

| Punto | Tema | Documento |
|---|---|---|
| 1 | Sistema de tickets | [punto-1-sistema-de-tickets.md](punto-1-sistema-de-tickets.md) |
| 3 | 8 repositorios, 8 pipelines y sus artifacts | [punto-3-repositorios-y-pipelines.md](punto-3-repositorios-y-pipelines.md) |
| 4 | Servidor web solo con comandos de Docker | [punto-4-servidor-web.md](punto-4-servidor-web.md) |
| 5 | Una imagen por servicio | [punto-5-imagen-por-servicio.md](punto-5-imagen-por-servicio.md) |
| 6 | Optimización de las imágenes | [punto-6-imagenes-optimizadas.md](punto-6-imagenes-optimizadas.md) |
| 7 | Scanners de seguridad | [punto-7-scanners.md](punto-7-scanners.md) |
| 8 | Imágenes firmadas, Docker Compose y Falco | [punto-8-firma-compose-y-falco.md](punto-8-firma-compose-y-falco.md) |
| Final | Despliegue en Kubernetes, en la nube | [kubernetes.md](kubernetes.md) |

Para grabar el video de la entrega: [guion-video.md](guion-video.md).

Para crear y borrar el clúster de AWS: [encender-y-apagar.md](../infra/kubernetes/aws/encender-y-apagar.md).

Cómo llega a AWS cada cambio, de forma automática: [actualizar-aws.md](actualizar-aws.md).

El punto 2 es una investigación aparte y no forma parte de este proyecto.

## Cómo se conectan los puntos

```mermaid
flowchart LR
  A["Push a develop<br/>(punto 3)"] --> B["Scanners del código<br/>(punto 7)"]
  B --> C["Construir la imagen<br/>(puntos 5 y 6)"]
  C --> D["Escanear y probar<br/>la imagen (punto 7)"]
  D --> E["Publicar y firmar<br/>(punto 8)"]
  E --> F["Desplegar en AWS<br/>(trabajo final)"]
```

Docker Compose levanta los 8 servicios del sistema (puntos 1 y 8), y Falco los vigila mientras corren (punto 8). Kubernetes ejecuta en la nube las mismas imágenes firmadas (trabajo final). El punto 4 es una práctica independiente.
