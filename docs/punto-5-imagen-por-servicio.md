# Punto 5. Una imagen por servicio

**Qué se pidió:** crear una imagen para cada uno de los 8 servicios y que cada uno corra en un solo contenedor.

**Resultado:** 8 Dockerfiles, 8 imágenes y 8 contenedores: una imagen y un contenedor por servicio.

## Imagen y contenedor

- Una **imagen** es el paquete: el programa con todo lo que necesita para funcionar. No cambia.
- Un **contenedor** es esa imagen en ejecución.
- El **Dockerfile** es la receta para construir la imagen.

```mermaid
flowchart LR
  C["Código del servicio"] --> B
  D["Dockerfile<br/>(la receta)"] --> B["docker build"]
  B --> I["Imagen<br/>(el paquete)"]
  I --> R["docker run"]
  E["Variables de entorno<br/>(configuración)"] --> R
  R --> K["Contenedor<br/>(en ejecución)"]
  K <--> V[("Volumen<br/>(datos, si los necesita)")]
```

## Las 8 imágenes

| Imagen | Base de la imagen final | Puerto interno |
|---|---|---|
| `entradasya-web` | Nginx sobre Alpine | 80 |
| `entradasya-auth` | Alpine + Node.js | 3001 |
| `entradasya-events` | Alpine + Python | 3002 |
| `entradasya-orders` | Alpine + Node.js | 3003 |
| `entradasya-payments` | Distroless (solo el programa en Go) | 3004 |
| `entradasya-tickets` | Alpine + Python | 3005 |
| `entradasya-notifications` | Alpine + Node.js | 3006 |
| `entradasya-checkin` | Distroless (solo el programa en Go) | 3007 |

El `Dockerfile` está en la raíz de cada repositorio, junto al código. PostgreSQL y Mailpit usan sus imágenes oficiales.

## Por qué un contenedor por servicio

- **Se actualizan por separado.** Cambiar `auth` no obliga a reconstruir ni reiniciar los demás.
- **Los fallos no se contagian.** Si `notifications` se detiene, se puede seguir comprando.
- **Cada uno lleva su lenguaje.** Node.js, Python y Go conviven sin mezclar sus dependencias.

## Cómo funciona un contenedor de EntradasYa

- **La configuración llega por variables de entorno.** La imagen no contiene contraseñas y sirve igual en cualquier máquina.
- **Solo `web` publica un puerto para los usuarios.** Los otros 7 servicios solo son accesibles dentro de la red de Docker.
- **Los datos están en volúmenes.** La base de datos y los PDF de las entradas no se pierden al recrear los contenedores.

## Cómo comprobarlo

Desde `infra/docker`, con los repositorios y el `.env` listos ([pasos 1 a 3](../infra/docker/README.md)):

```bash
docker compose build     # construye las 8 imágenes
docker compose up -d     # crea los contenedores
docker compose ps        # los muestra
```

`docker compose ps` debe mostrar 10 contenedores: los 8 servicios, `postgres` y `mailpit`.

Para construir una sola imagen sin Compose, desde la carpeta de ese servicio:

```bash
docker build -t entradasya-auth .
```
