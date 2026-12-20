# Punto 6. Optimización de las imágenes

**Qué se pidió:** optimizar las imágenes con las técnicas vistas en clase.

**Resultado:** las 8 imágenes pasaron de **1303 MB a 800 MB en total, un 39 % menos**. Además tienen menos programas instalados, así que hay menos que proteger.

## Tamaños

| Servicio | Antes | Ahora | Reducción |
|---|---|---|---|
| web | 74 MB | 32 MB | 56 % |
| auth | 206 MB | 128 MB | 38 % |
| events | 253 MB | 149 MB | 41 % |
| orders | 205 MB | 127 MB | 38 % |
| payments | 28 MB | 22 MB | 23 % |
| tickets | 303 MB | 192 MB | 37 % |
| notifications | 204 MB | 128 MB | 37 % |
| checkin | 29 MB | 22 MB | 23 % |
| **Total** | **1303 MB** | **800 MB** | **39 %** |

"Antes" son los Dockerfiles del commit [`d7a7a54`](https://github.com/soluciones-lp/eventos/tree/d7a7a54/servicios). "Ahora" es la versión `v4`. Los tamaños son los que muestra `docker images` en Docker Desktop.

La versión optimizada llegó a pesar 736 MB. Subió a 800 MB al instalar los parches de seguridad que pidieron los scanners ([punto 7](punto-7-scanners.md)): preferimos una imagen algo más grande y sin fallos conocidos graves.

## Técnicas aplicadas

**1. Construcción en varias etapas (multi-stage).** Una etapa instala o compila; la imagen final copia solo el resultado. Las herramientas de construcción (npm, pip, el compilador de Go) no llegan a la imagen final.

```dockerfile
# Etapa 1: tiene npm, solo para instalar dependencias
FROM node:24-alpine AS deps
...
RUN npm ci --omit=dev

# Etapa 2: la imagen final, sin npm
FROM alpine:3.24
RUN apk upgrade --no-cache && apk add --no-cache nodejs && adduser -D -H appuser
COPY --from=deps /app/node_modules ./node_modules
```

```mermaid
flowchart LR
  subgraph E1["Etapa 1: se descarta"]
    N["Node.js + npm"] --> NM["node_modules"]
  end
  subgraph E2["Etapa 2: imagen final"]
    A["Alpine + Node.js"]
    M["node_modules"]
    S["Código del servicio"]
  end
  NM -->|"COPY --from=deps"| M
```

**2. Bases mínimas.**

| Servicios | Base final | Por qué |
|---|---|---|
| auth, orders, notifications, events, tickets | Alpine | Linux muy pequeño; se añade solo Node.js o Python |
| payments, checkin | Distroless | Go genera un único archivo ejecutable: no necesita ni una terminal |
| web | Nginx `alpine-slim` | Nginx sin los módulos que no usamos |

**3. Solo dependencias de producción.** `npm ci --omit=dev` deja fuera las herramientas de desarrollo.

**4. Orden de las capas.** Primero se copia la lista de dependencias y después el código. Si solo cambia el código, Docker reutiliza las dependencias ya instaladas y construye más rápido.

```mermaid
flowchart TD
  L1["Imagen base<br/>se reutiliza"] --> L2["COPY package.json<br/>se reutiliza"]
  L2 --> L3["Instalar dependencias (lo más lento)<br/>se reutiliza"]
  L3 --> L4["COPY src<br/><b>se rehace: aquí cambió el código</b>"]
```

**5. Caché fuera de la imagen.** `RUN --mount=type=cache` guarda las descargas de npm, pip y Go en la PC, no en la imagen.

**6. `.dockerignore`.** Evita copiar `node_modules`, `.git` y los archivos `.env`, que contienen contraseñas.

**7. Ejecutables de Go reducidos.** `-ldflags="-s -w"` quita la información de depuración.

**8. Usuario sin privilegios.** Los 7 servicios internos no corren como root. No reduce el tamaño, pero limita el daño si alguien entra al contenedor.

## Cómo comprobarlo

```bash
docker images                                   # tamaños
docker history fpl3001/entradasya-auth:v4       # qué ocupa cada capa
docker run --rm fpl3001/entradasya-auth:v4 npm  # debe fallar: npm no está
```

Las imágenes optimizadas pasaron una compra completa: registro, pago, PDF con QR, correo e ingreso.
