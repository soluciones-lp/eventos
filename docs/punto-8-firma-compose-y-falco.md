# Punto 8. Imágenes firmadas, Docker Compose y Falco

**Qué se pidió:** firmar las imágenes, ejecutar todos los servicios con Docker Compose, subir los 8 repositorios a GitHub y, como extra, implementar la herramienta de seguridad de contenedores "Falcon".

**Resultado:**

| Parte | Estado |
|---|---|
| Imágenes firmadas | Las 8, con Cosign |
| Docker Compose | Levanta los 8 servicios, PostgreSQL y Mailpit |
| Repositorios en GitHub | Los 8, con su pipeline ([punto 3](punto-3-repositorios-y-pipelines.md)) |
| Extra | Falco, con una regla propia y un panel web |

Interpretamos "Falcon" como [Falco](https://falco.org), la herramienta libre de vigilancia de contenedores. CrowdStrike Falcon es otro producto, comercial.

## 1. Imágenes firmadas

**Para qué sirve.** La firma permite comprobar dos cosas: que la imagen la creó nuestro pipeline y que nadie la cambió después.

**Cómo funciona.** Usamos [Cosign](https://docs.sigstore.dev) sin claves propias:

1. El pipeline publica la imagen en GitHub Packages (`ghcr.io`).
2. GitHub certifica qué repositorio y qué pipeline se están ejecutando.
3. Cosign firma la imagen con esa identidad y deja constancia en un registro público.
4. El pipeline verifica la firma, y solo entonces mueve la etiqueta `develop` a esa imagen.

Como no hay una clave guardada, no hay clave que se pueda robar. Se firma el digest (la huella exacta de la imagen) y no la etiqueta, porque una etiqueta puede pasar a apuntar a otra imagen.

**Cómo comprobarlo.** Necesitas Cosign (`winget install Sigstore.Cosign --rename cosign`) y una sesión en `ghcr.io`, porque las imágenes son privadas. El comando va en una sola línea:

```bash
cosign verify ghcr.io/soluciones-lp/entradasya-auth:develop --certificate-oidc-issuer https://token.actions.githubusercontent.com --certificate-identity https://github.com/soluciones-lp/entradasya-auth/.github/workflows/ci.yml@refs/heads/develop
```

Debe mostrar `The cosign claims were validated`. Las 8 imágenes pasan esta verificación.

Si en la identidad se escribe otro repositorio, por ejemplo `entradasya-web`, Cosign la rechaza con `no matching CertificateIdentity found`.

## 2. Docker Compose

[docker-compose.yml](../infra/docker/docker-compose.yml) describe los 10 contenedores: los 8 servicios, PostgreSQL y Mailpit. Un solo comando los levanta:

```bash
docker compose up -d
```

- **Construye desde los 8 repositorios**, que deben estar clonados en la carpeta `repos`, junto a este proyecto.
- **Respeta el orden:** los servicios que usan la base de datos esperan a que PostgreSQL esté listo.
- **Una sola entrada:** los usuarios llegan por `web`. Los otros servicios no publican puertos. Mailpit publica el 8025 para ver los correos.
- **Contraseñas fuera del código:** están en un archivo `.env` que no se sube a GitHub.
- **Datos en volúmenes:** la base de datos y los PDF se conservan aunque se borren los contenedores.

**Cómo comprobarlo:** sigue el [README de infra/docker](../infra/docker/README.md). `docker compose ps` debe mostrar los 10 contenedores en marcha.

## 3. Falco

Los scanners revisan la imagen **antes** de usarla. Falco vigila los contenedores **mientras corren**: observa lo que le piden al sistema operativo y avisa si algo no es normal. Detecta y avisa; no bloquea.

| Acción de prueba | Resultado |
|---|---|
| Usar la web con normalidad | Ninguna alerta |
| Abrir una terminal dentro de `auth` | 2 alertas: una regla de Falco y la nuestra |
| Ejecutar un comando en `tickets` sin terminal, como haría un atacante | 1 alerta: solo lo detecta nuestra regla |
| Leer `/etc/shadow`, el archivo de contraseñas | 1 alerta |
| Abrir una terminal en `payments` | Falla: su imagen no tiene terminal |

[Nuestra regla](../infra/falco/reglas-entradasya.yaml) se basa en que los 8 servicios nunca abren una terminal por su cuenta. Si aparece una, alguien entró.

**Cómo comprobarlo.** Con EntradasYa en marcha, desde `infra/falco`:

```bash
docker compose -f docker-compose.yml -f docker-compose.ui.yml up -d
```

Abre el panel en http://localhost:2802. Después, desde `infra/docker`, abre una terminal en un servicio y sal con `exit`:

```bash
docker compose exec auth sh
```

Las dos alertas aparecen en el panel en unos 10 segundos. La demostración completa está en el [README de Falco](../infra/falco/README.md).

## Cómo se complementan

| Momento | Herramienta | Pregunta que responde |
|---|---|---|
| Antes de publicar | Scanners ([punto 7](punto-7-scanners.md)) | ¿La imagen tiene fallos conocidos? |
| Al descargarla | Firma con Cosign | ¿Es la imagen que creó nuestro pipeline? |
| En ejecución | Falco | ¿El contenedor hace algo extraño? |
