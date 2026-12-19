# Servidor web solo con comandos de Docker

Levantamos **Nginx, Apache y Tomcat** con mapeo de puertos, una red propia y un volumen propio. Sin Dockerfile ni Docker Compose: solo comandos `docker`.

```
            tu navegador
   :8181        :8182        :8183      ← puertos de tu PC
     │            │            │
┌────▼────┐  ┌────▼─────┐ ┌────▼─────┐
│web-nginx│  │web-apache│ │web-tomcat│  ← red propia: red-web
│   :80   │  │   :80    │ │  :8080   │
└────┬────┘  └────┬─────┘ └────┬─────┘
     └────────────┼────────────┘
          volumen: datos-web            ← la página está aquí, no en los contenedores
```

Los comandos son los mismos en PowerShell, Git Bash y Linux. Necesitas Docker encendido y los puertos 8181, 8182 y 8183 libres.

## 1. Crear la red y el volumen

```bash
docker network create red-web
docker volume create datos-web
```

- **Red propia:** los contenedores que están en ella se encuentran por su nombre. En la red por defecto de Docker eso no funciona.
- **Volumen:** guarda los datos fuera del contenedor. Si el contenedor se borra, los datos siguen.

Para verlos: `docker network ls` y `docker volume ls`.

## 2. Levantar Nginx

```bash
docker run -d --name web-nginx --network red-web -p 8181:80 -v datos-web:/usr/share/nginx/html nginx:1.30-alpine
```

| Parte | Qué hace |
|---|---|
| `-d` | Deja el contenedor corriendo en segundo plano |
| `--name web-nginx` | Le pone nombre. También es su dirección dentro de la red |
| `--network red-web` | Lo conecta a nuestra red |
| `-p 8181:80` | Mapeo de puertos: el **8181 de tu PC** lleva al **80 del contenedor** |
| `-v datos-web:/usr/share/nginx/html` | Monta el volumen en la carpeta donde Nginx busca las páginas |
| `nginx:1.30-alpine` | La imagen y su versión |

Abre http://localhost:8181: aparece la página de bienvenida de Nginx. Como el volumen estaba vacío, Docker copió en él los archivos de la imagen.

## 3. Cambiar la página

```bash
docker exec web-nginx sh -c "echo '<h1>Hola desde un volumen de Docker</h1>' > /usr/share/nginx/html/index.html"
```

Recarga http://localhost:8181. El cambio se guardó en el volumen, no en el contenedor.

## 4. Levantar Apache y Tomcat con el mismo volumen

```bash
docker run -d --name web-apache --network red-web -p 8182:80 -v datos-web:/usr/local/apache2/htdocs:ro httpd:2.4-alpine
docker run -d --name web-tomcat --network red-web -p 8183:8080 -v datos-web:/usr/local/tomcat/webapps/ROOT:ro tomcat:11.0-jre21-temurin
docker ps
```

Abre http://localhost:8182 (Apache) y http://localhost:8183 (Tomcat, que tarda unos segundos en arrancar). Muestran **la misma página**, porque leen el mismo volumen.

- Cada servidor busca las páginas en una carpeta distinta, por eso cambia la ruta de `-v`.
- Tomcat escucha en el 8080, no en el 80. Por eso su mapeo es `8183:8080`.
- `:ro` es solo lectura: Apache y Tomcat pueden mostrar la página, pero no modificarla.

## 5. Comprobar la red

Desde Nginx, pide la página a los otros dos **por su nombre**:

```bash
docker exec web-nginx wget -qO- http://web-apache
docker exec web-nginx wget -qO- http://web-tomcat:8080
```

Responden con la página. Se usa el puerto del contenedor (80 y 8080), no el de tu PC.

Ahora, desde un contenedor que **no** está en la red:

```bash
docker run --rm alpine:3.24 wget -T 5 -qO- http://web-apache
```

Debe fallar con `bad address 'web-apache'`: fuera de la red, ese nombre no existe.

## 6. Comprobar el volumen

Borra el contenedor de Nginx y créalo de nuevo:

```bash
docker rm -f web-nginx
docker run -d --name web-nginx --network red-web -p 8181:80 -v datos-web:/usr/share/nginx/html nginx:1.30-alpine
```

Recarga http://localhost:8181: la página sigue ahí, aunque el contenedor es nuevo.

## 7. Comandos para revisar

```bash
docker logs web-nginx
docker port web-nginx
docker network inspect red-web
docker volume inspect datos-web
```

| Comando | Qué muestra |
|---|---|
| `docker logs` | Las visitas y los errores del servidor |
| `docker port` | El mapeo de puertos |
| `docker network inspect` | Los contenedores conectados y su IP |
| `docker volume inspect` | Dónde guarda Docker los datos |

## 8. Limpiar

```bash
docker rm -f web-nginx web-apache web-tomcat
docker network rm red-web
docker volume rm datos-web
```

El último comando **borra la página**: es el único que elimina los datos.

## Problemas frecuentes

- **`port is already allocated` o `ports are not available`:** otro programa usa ese puerto. Cambia solo el número de la izquierda, por ejemplo `-p 8191:80`. Si el contenedor quedó creado, bórralo antes con `docker rm -f web-nginx`.
- **`The container name is already in use`:** ya existe un contenedor con ese nombre. Bórralo con `docker rm -f` y el nombre.
- **Tomcat responde 404 o no carga:** espera unos segundos y recarga. Si sigue igual, revisa `docker logs web-tomcat`.
