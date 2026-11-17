# Bitácora: payments (grupo 5)

Go. Ver también [general.md](general.md) (G-08 Go y el PATH).

## Desarrollo local (Windows)

### PAY-01 · Go no estaba instalado
- **Fecha:** 17/11/2026 · **Tipo:** instalación
- **Solución:** instalar Go desde https://go.dev/dl/ (instalador `.msi` para Windows amd64). Versión usada: go1.27.4. Después, abrir una terminal nueva (ver [G-08](general.md)).

### PAY-02 · El esqueleto no traía `go.sum`
- **Fecha:** 17/11/2026 · **Tipo:** versiones
- **Situación:** el esqueleto traía `go.mod` pero no `go.sum`. Sin ese archivo, Go se niega a compilar (`missing go.sum entry`). No llegamos a ver el error, porque se ejecutó `go mod tidy` antes de compilar.
- **Solución:** ejecutar `go mod tidy` una vez. Descarga las dependencias, genera `go.sum` y completa las dependencias indirectas en `go.mod`.
- **Para no repetirlo:** **subir `go.sum` al repositorio.** Fija versiones exactas, y el servidor compila lo mismo que se probó.

### PAY-03 · El binario compilado no debe subirse al repositorio
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Situación:** `go build -o payments.exe .` deja un ejecutable de unos 16 MB en la carpeta.
- **Medida tomada:** `.gitignore` incluye `/payments` y `/payments.exe` (en checkin, `/checkin` y `/checkin.exe`). En el servidor se compila ahí mismo (`go build -o payments .`).

### PAY-04 · Comprobación de que no se guardan datos de la tarjeta
- **Fecha:** 17/11/2026 · **Tipo:** desarrollo
- **Comprobación:** después de las pruebas, se buscó el número completo y el CVV en el log y en la tabla `payments`. 0 apariciones: solo se guardan `card_last4` (por ejemplo, `1111`) y el resultado.

## Despliegue (servidor Ubuntu)

- Ver [D-03](general.md#d-03--go-fallaba-al-compilar-fatal-error-errnoh-no-such-file-or-directory): en Ubuntu se compila con `CGO_ENABLED=0`.
