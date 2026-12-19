# Imagen del servicio tickets (Python + FastAPI). Dos etapas:
#   1) alpine + pip: solo se usa para instalar dependencias.
#   2) alpine + python3: en ejecución no hace falta pip.
# Las dos etapas usan la misma versión de Alpine para que coincida la versión de Python.

# ---- Etapa 1: dependencias ----
FROM alpine:3.24 AS deps
RUN apk add --no-cache py3-pip
COPY requirements.txt .
# --only-binary: usa paquetes ya compilados; si faltara alguno, falla aquí en vez de pedir un compilador
# La caché de pip vive fuera de la imagen (cache mount): no se vuelve a descargar ni ocupa espacio
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --only-binary=:all: --root-user-action=ignore --disable-pip-version-check \
    --target /deps -r requirements.txt

# ---- Etapa 2: ejecución ----
FROM alpine:3.24
# UID 999: el mismo de las imágenes anteriores, para poder escribir en los volúmenes que ya existen
RUN apk add --no-cache python3 && adduser -D -H -u 999 -G nogroup appuser
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/opt/deps
COPY --from=deps /deps /opt/deps
COPY app ./app
COPY sql ./sql

# Carpeta de los PDF: montar un volumen aquí para no perderlos al recrear el contenedor
ENV TICKETS_STORAGE_DIR=/data/tickets
RUN mkdir -p /data/tickets && chown appuser /data/tickets

USER appuser
EXPOSE 3005
CMD ["python3", "-m", "app.main"]
