# Imagen del servicio payments (Go). Dos etapas: compilar y luego copiar solo el binario.
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /out/payments .

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata && adduser -D appuser
WORKDIR /app
COPY --from=build /out/payments /app/payments
COPY sql ./sql
USER appuser
EXPOSE 3004
CMD ["/app/payments"]
