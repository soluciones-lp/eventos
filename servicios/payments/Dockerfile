# Imagen del servicio payments (Go). Dos etapas: compilar y luego copiar solo el binario.
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
# Módulos y caché de compilación fuera de la imagen: rebuilds sin volver a descargar
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY *.go ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/payments .

# distroless/static: sin shell ni gestor de paquetes; ya trae certificados, zonas horarias
# y el usuario "nonroot". Pesa ~2 MB (alpine + apk add pesaba ~10 MB).
FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=build /out/payments /app/payments
COPY sql ./sql
EXPOSE 3004
ENTRYPOINT ["/app/payments"]
