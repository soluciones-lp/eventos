# Punto 4. Servidor web solo con comandos de Docker

**Qué se pidió:** levantar un servidor web con comandos de Docker, sin Dockerfile, con mapeo de puertos, una red propia y volúmenes.

**Resultado:** tres servidores web (Nginx, Apache y Tomcat) que muestran la misma página desde un volumen compartido. La guía paso a paso está en [practicas/servidor-web-docker.md](../practicas/servidor-web-docker.md).

## Lo que se levanta

| Contenedor | Servidor | Puerto en la PC → puerto del contenedor |
|---|---|---|
| `web-nginx` | Nginx | 8181 → 80 |
| `web-apache` | Apache | 8182 → 80 |
| `web-tomcat` | Tomcat | 8183 → 8080 |

Los tres están en la red `red-web` y usan el volumen `datos-web`.

```mermaid
flowchart LR
  B([Navegador])
  subgraph PC["La PC, con Docker"]
    subgraph R["Red red-web"]
      N["web-nginx<br/>puerto 80"]
      A["web-apache<br/>puerto 80"]
      T["web-tomcat<br/>puerto 8080"]
    end
    V[("Volumen datos-web<br/>la página")]
  end
  B -->|8181| N
  B -->|8182| A
  B -->|8183| T
  N <-->|Lee y escribe| V
  V -->|Solo lectura| A
  V -->|Solo lectura| T
```

## Los comandos

```bash
docker network create red-web
docker volume create datos-web

docker run -d --name web-nginx --network red-web -p 8181:80 -v datos-web:/usr/share/nginx/html nginx:1.30-alpine
docker run -d --name web-apache --network red-web -p 8182:80 -v datos-web:/usr/local/apache2/htdocs:ro httpd:2.4-alpine
docker run -d --name web-tomcat --network red-web -p 8183:8080 -v datos-web:/usr/local/tomcat/webapps/ROOT:ro tomcat:11.0-jre21-temurin
```

## Qué demuestra cada parte

**Mapeo de puertos (`-p 8181:80`).** El contenedor tiene sus propios puertos, aislados de la PC. El mapeo conecta el 8181 de la PC con el 80 del contenedor. Por eso dos servidores pueden usar el 80 por dentro sin chocar.

**Red propia (`--network red-web`).** Los contenedores de la misma red se encuentran por su nombre:

```bash
docker exec web-nginx wget -qO- http://web-apache
```

Desde un contenedor fuera de la red, el mismo nombre no existe. Este comando debe fallar con `bad address`:

```bash
docker run --rm alpine:3.24 wget -T 5 -qO- http://web-apache
```

**Volumen (`-v datos-web:...`).** La página se guarda fuera de los contenedores. Esto tiene dos efectos visibles:

- Al cambiarla desde Nginx, cambia también en Apache y Tomcat.
- Al borrar el contenedor de Nginx y crearlo de nuevo, la página sigue ahí.

Apache y Tomcat montan el volumen con `:ro` (solo lectura): pueden mostrar la página, pero no modificarla.

## Cómo comprobarlo

Sigue la [guía](../practicas/servidor-web-docker.md) y abre http://localhost:8181, http://localhost:8182 y http://localhost:8183. Para quitar todo:

```bash
docker rm -f web-nginx web-apache web-tomcat
docker network rm red-web
docker volume rm datos-web
```
