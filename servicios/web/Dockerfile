# Imagen de web: compila React con Vite y lo sirve con Nginx.
# Nginx también es el gateway: reenvía /api/<servicio> a los otros contenedores.

# ---- Etapa 1: compilar ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Vite lee estas variables al COMPILAR (no al arrancar el contenedor).
# false = la web llama a los servicios reales por /api/...
ARG VITE_USE_MOCKS=false
ARG VITE_REAL_SERVICES=
ENV VITE_USE_MOCKS=$VITE_USE_MOCKS VITE_REAL_SERVICES=$VITE_REAL_SERVICES
RUN npm run build

# ---- Etapa 2: servir ----
FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
