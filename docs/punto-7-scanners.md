# Punto 7. Scanners de seguridad

**Qué se pidió:** aplicar Semgrep, Trivy y Hadolint, y buscar otros scanners.

**Resultado:** los tres, más **Gitleaks**, se ejecutan en los 8 pipelines con cada push a `develop`. Si encuentran algo grave, la imagen no se publica.

## Qué revisa cada uno

| Scanner | Qué revisa | Cuándo detiene el pipeline |
|---|---|---|
| [Hadolint](https://github.com/hadolint/hadolint) | Buenas prácticas del Dockerfile | Avisos de nivel *warning* o superior |
| [Semgrep](https://semgrep.dev) | Errores de seguridad en nuestro código | Hallazgos de severidad *ERROR* |
| [Trivy](https://trivy.dev) | Fallos conocidos en las dependencias y en la imagen | *HIGH* o *CRITICAL* que ya tienen corrección |
| [Gitleaks](https://github.com/gitleaks/gitleaks) (adicional) | Contraseñas y claves subidas por error | Cualquier hallazgo |

**Por qué Gitleaks:** está especializado en contraseñas y claves, que no son el objetivo de los otros tres. Además revisa los commits antiguos, donde una clave sigue visible aunque después se haya borrado del archivo.

## Dónde corren

```mermaid
flowchart LR
  subgraph S["Trabajo: seguridad"]
    H[Hadolint] --> G[Semgrep] --> L[Gitleaks] --> T[Trivy: dependencias]
  end
  subgraph C["Trabajo: ci"]
    B[Construir imagen] --> I[Trivy: imagen] --> P[Probar]
  end
  S --> C --> F["Trabajo: publicar"]
```

Trivy se usa dos veces: sobre las dependencias, antes de construir, y sobre la imagen terminada, porque la imagen base también puede traer fallos. En el trabajo `seguridad` se ejecutan los cuatro aunque uno falle, para ver todos los problemas juntos.

Cada scanner corre en su propio contenedor, con la versión fijada por digest (la huella de la imagen). Así siempre se ejecuta exactamente la misma.

## Qué encontraron y cómo se corrigió

| Dónde | Hallazgo | Gravedad |
|---|---|---|
| events y tickets | PyJWT, la librería que valida las sesiones | Crítica |
| payments y checkin | pgx, la conexión a PostgreSQL | Crítica |
| events y tickets | FastAPI/Starlette | Alta |
| notifications | nodemailer | Alta |
| web | react-router | Alta |
| checkin | La librería JWT de Go | Alta |
| 6 imágenes | Paquetes de Alpine | Alta |

Todos se corrigieron actualizando las versiones. Después se repitió la compra completa para comprobar que nada se había roto.

## Falsos positivos

Un scanner también avisa de cosas que no son un problema. Los que aparecieron están justificados en el código:

- **Semgrep:** consultas SQL en `events` y `tickets` que solo insertan textos fijos, nunca datos del usuario. Llevan un comentario `nosemgrep`.
- **Gitleaks:** el texto de ejemplo de `.env.example`. La excepción está en `.gitleaks.toml`.

## Cómo comprobarlo

En **Actions**, abre la última ejecución de cualquier servicio: cada scanner es un paso de los trabajos `seguridad` y `ci`. Los reportes completos están en los artifacts `<servicio>-seguridad-codigo` y `<servicio>-seguridad-imagen`.

Para ejecutarlos en la PC, desde la carpeta de un servicio:

```bash
docker run --rm -v "${PWD}:/src:ro" -w /src hadolint/hadolint:v2.17.0-alpine hadolint Dockerfile
docker run --rm -v "${PWD}:/src:ro" aquasec/trivy:0.77.0 fs --scanners vuln --severity HIGH,CRITICAL /src
```

## Límites

- **Un pipeline puede fallar sin que nadie cambie nada**, cuando se publica un fallo nuevo en una dependencia. Se resuelve actualizándola.
- **Queda un fallo conocido en Vite**, la herramienta con la que se programa la web. No llega a la imagen final; corregirlo exige pasar a una versión mayor.
- **Los scanners solo detectan problemas conocidos.** Para vigilar lo que ocurre con el sistema en marcha está Falco ([punto 8](punto-8-firma-compose-y-falco.md)).
