# Bitácora: checkin (grupo 8)

Go. Ver también [general.md](general.md) y [payments.md](payments.md) (Go y `go.sum`).

## Desarrollo local (Windows)

### CHK-01 · `gofmt` marcaba un archivo del esqueleto
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Síntoma:** `gofmt -l .` listaba `auth.go`.
- **Causa:** la alineación de los campos del struct `Claims` no seguía el formato estándar de Go.
- **Solución:** `gofmt -w auth.go`. El funcionamiento no cambia.
- **Para no repetirlo:** ejecutar `gofmt -l .` y `go vet ./...` antes de subir cambios. El pipeline puede hacerlo automáticamente.

### CHK-02 · `go.sum` faltante
- **Fecha:** 17/11/2026 · **Tipo:** versiones
- **Solución:** `go mod tidy`, igual que en [PAY-02](payments.md).

### CHK-03 · Dos porteros escaneando la misma entrada al mismo tiempo
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Prueba:** 10 escaneos simultáneos del mismo código.
- **Resultado:** 1 `allowed` y 9 `ALREADY_USED`. Se usa `INSERT ... ON CONFLICT (ticket_id) DO NOTHING RETURNING` sobre `UNIQUE (ticket_id)`, que equivale a capturar el error `23505` que menciona el contrato.

### CHK-04 · Si no se puede validar, nadie pasa
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Prueba:** una copia de checkin con `TICKETS_URL` apuntando a un puerto vacío, y otra con un `INTERNAL_API_KEY` incorrecto.
- **Resultado:** las dos responden `503 SERVICE_UNAVAILABLE`, y la web muestra el error, no el verde.

## Despliegue (servidor Ubuntu)

- Ver [D-03](general.md#d-03--go-fallaba-al-compilar-fatal-error-errnoh-no-such-file-or-directory): en Ubuntu se compila con `CGO_ENABLED=0`.
