# Imagen del servicio orders (Node.js + Express). Dos etapas:
#   1) node:24-alpine trae npm: solo se usa para instalar dependencias.
#   2) alpine + nodejs: en ejecución no hacen falta npm, yarn ni corepack.

# ---- Etapa 1: dependencias ----
FROM node:24-alpine AS deps
WORKDIR /app
COPY package*.json ./
# La caché de npm vive fuera de la imagen (cache mount): no se vuelve a descargar ni ocupa espacio
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# ---- Etapa 2: ejecución ----
FROM alpine:3.24
RUN apk add --no-cache nodejs && adduser -D -H appuser
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY sql ./sql

USER appuser
EXPOSE 3003
CMD ["node", "src/index.js"]
