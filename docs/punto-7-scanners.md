# Punto 7. Scanners de seguridad

**Qué se pidió:** usar tres scanners: Semgrep, Grype y Gitleaks. La lista inicial incluía Trivy y Hadolint; el ingeniero pidió después dejar solo estos tres.

**Resultado:** los tres se ejecutan en los 8 pipelines con cada push a `develop`. Si encuentran algo grave, la imagen no se publica ni llega a AWS.

## Qué revisa cada uno

| Scanner | Qué revisa | Cuándo detiene el pipeline |
|---|---|---|
| [Semgrep](https://semgrep.dev) | Errores de seguridad en nuestro código | Hallazgos de severidad *ERROR* |
| [Grype](https://github.com/anchore/grype) | Fallos conocidos en las dependencias y en la imagen | *HIGH* o *CRITICAL* que ya tienen corrección |
| [Gitleaks](https://github.com/gitleaks/gitleaks) | Contraseñas y claves subidas por error | Cualquier hallazgo |

**Por qué se complementan:** Semgrep mira el código que escribimos, Grype lo que usamos de otros y Gitleaks las contraseñas y claves. Gitleaks además revisa los commits antiguos, donde una clave sigue visible aunque después se haya borrado del archivo.

## Cómo funciona cada uno

### Semgrep: nuestro código

```mermaid
flowchart LR
  C["Código del servicio"] --> S
  R["Reglas públicas<br/>(p/default)"] --> S["Semgrep compara el código<br/>con patrones inseguros"]
  S --> Q{"¿Hallazgo de<br/>severidad ERROR?"}
  Q -->|No| OK["Continúa"]
  Q -->|Sí| X["Detiene el pipeline"]
```

Lee el código sin ejecutarlo. No busca solo texto: entiende la estructura del lenguaje. Por ejemplo, reconoce una consulta SQL armada con texto variable.

### Grype: dependencias e imagen

```mermaid
flowchart LR
  D["Código:<br/>lista de dependencias"] --> L
  I["Imagen:<br/>programas instalados"] --> L["Hace la lista de<br/>paquetes y versiones"]
  L --> G["Grype compara"]
  B[("Base de fallos<br/>conocidos")] --> G
  G --> Q{"¿HIGH o CRITICAL<br/>con corrección?"}
  Q -->|No| OK["Continúa"]
  Q -->|Sí| X["Detiene el pipeline"]
```

No analiza nuestro código. Mira qué versión usamos de cada paquete y si alguien ya publicó un fallo de esa versión.

### Gitleaks: contraseñas y claves

```mermaid
flowchart LR
  H["Todos los commits,<br/>también los antiguos"] --> G["Gitleaks busca textos<br/>con forma de clave"]
  E[".gitleaks.toml<br/>(excepciones)"] --> G
  G --> Q{"¿Encontró<br/>alguna?"}
  Q -->|No| OK["Continúa"]
  Q -->|Sí| X["Detiene el pipeline"]
```

En el reporte, la clave encontrada sale tapada para no volver a mostrarla.

## Dónde corren

```mermaid
flowchart LR
  subgraph S["Trabajo: seguridad"]
    G[Semgrep] --> L[Gitleaks] --> T[Grype: dependencias]
  end
  subgraph C["Trabajo: ci"]
    B[Construir imagen] --> I[Grype: imagen] --> P[Probar]
  end
  S --> C --> F["Trabajo: publicar"] --> D["Trabajo: desplegar"]
```

Grype se usa dos veces: sobre las dependencias, antes de construir, y sobre la imagen terminada, porque la imagen base también puede traer fallos. En el trabajo `seguridad` se ejecutan los tres aunque uno falle, para ver todos los problemas juntos.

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

Estos fallos se encontraron con Trivy, el scanner que se usaba entonces. Al cambiar a Grype se hicieron dos comprobaciones:

- **Con las versiones actuales**, los 8 servicios pasan. Solo queda un aviso de gravedad media en `python-dotenv` (events y tickets), que no detiene el pipeline.
- **Con versiones antiguas**, Grype detecta los fallos de la tabla y responde con error, salvo los de pgx (ver [Límites](#límites)).

## Falsos positivos

Un scanner también avisa de cosas que no son un problema. Los que aparecieron están justificados en el código:

- **Semgrep:** consultas SQL en `events` y `tickets` que solo insertan textos fijos, nunca datos del usuario. Llevan un comentario `nosemgrep`.
- **Gitleaks:** el texto de ejemplo de `.env.example`. La excepción está en `.gitleaks.toml`.

## Cómo comprobarlo

En **Actions**, abre la última ejecución de cualquier servicio: cada scanner es un paso de los trabajos `seguridad` y `ci`. Los reportes completos están en los artifacts `<servicio>-seguridad-codigo` y `<servicio>-seguridad-imagen`.

Para ejecutarlos en la PC, desde la carpeta de un servicio:

```bash
docker run --rm -v "${PWD}:/src:ro" -w /src semgrep/semgrep:1.188.0 semgrep scan --config p/default --metrics=off --severity ERROR
docker run --rm -v "${PWD}:/src:ro" zricethezav/gitleaks:v8.30.1 git /src --no-banner --redact
docker run --rm -v "${PWD}:/src:ro" -v grype-db:/db -e GRYPE_DB_CACHE_DIR=/db anchore/grype:v0.124.0 dir:/src --only-fixed --fail-on high
```

La primera vez, Grype tarda unos minutos porque descarga su base de fallos conocidos, que ocupa unos 4 GB. Queda guardada en el volumen `grype-db`; se borra con `docker volume rm grype-db`.

## Límites

- **Un pipeline puede fallar sin que nadie cambie nada**, cuando se publica un fallo nuevo en una dependencia. Se resuelve actualizándola.
- **Queda un fallo conocido en Vite**, la herramienta con la que se programa la web. No llega a la imagen final; corregirlo exige pasar a una versión mayor.
- **Ningún scanner lo ve todo.** Grype no informa los dos fallos críticos que Trivy encontró en la versión antigua de pgx (CVE-2026-33815 y CVE-2026-33816). Nuestro código ya usa una versión corregida.
- **Ya no se revisan las buenas prácticas del Dockerfile**, que era el trabajo de Hadolint.
- **Los scanners solo detectan problemas conocidos.** Para vigilar lo que ocurre con el sistema en marcha está Falco ([punto 8](punto-8-firma-compose-y-falco.md)).
