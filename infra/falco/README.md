# Falco: vigilancia de los contenedores de EntradasYa

Los scanners del pipeline (Trivy, Semgrep, Hadolint y Gitleaks) revisan la imagen **antes** de usarla. [Falco](https://falco.org) vigila lo que hacen los contenedores **mientras corren**: observa las llamadas al sistema desde el kernel y avisa cuando algo no es normal. Detecta y avisa; no bloquea.

| Archivo | Qué es |
|---|---|
| [docker-compose.yml](docker-compose.yml) | El contenedor de Falco. Va aparte de los servicios y vigila todos los contenedores de la máquina |
| [docker-compose.ui.yml](docker-compose.ui.yml) | Opcional: un panel web para ver las alertas |
| [reglas-entradasya.yaml](reglas-entradasya.yaml) | Nuestra regla: ninguna shell dentro de los 8 servicios. Se suma a las reglas que trae Falco |

## Demostración

Necesitas EntradasYa corriendo (ver [infra/docker](../docker/README.md)).

**1. Enciende Falco y mira las alertas.** Desde `infra/falco`:

```bash
docker compose up -d
docker compose logs -f
```

Al arrancar muestra avisos `TOCTOU mitigation` en Docker Desktop: el kernel de WSL no admite esa protección adicional. La detección funciona igual.

**2. Usa la web con normalidad** (inicia sesión, compra una entrada). No debe aparecer ninguna alerta.

**3. Abre una terminal dentro de un contenedor**, como haría un intruso. En otra ventana, desde `infra/docker`:

```bash
docker compose exec auth sh
```

Aparecen dos alertas, la regla por defecto y la nuestra (aquí, recortadas):

```
Notice  A shell was spawned in a container with an attached terminal | process=sh parent=containerd-shim ...
Warning Shell en un servicio de EntradasYa | contenedor=docker-auth-1 imagen=.../entradasya-auth comando=sh ...
```

Sal con `exit`.

**4. Ejecuta un comando sin abrir una terminal**, como en un ataque a través de un fallo del servicio. Solo lo detecta nuestra regla:

```bash
docker compose exec -T tickets sh -c whoami
```

**5. Lee el archivo de contraseñas como root.** Lo detecta una regla por defecto, `Sensitive file opened for reading`:

```bash
docker compose exec -u 0 auth cat /etc/shadow
```

**6. Intenta lo mismo en `payments`:**

```bash
docker compose exec payments sh
```

Falla con `"sh": executable file not found`: la imagen es distroless y no tiene shell. No hay alerta porque no llegó a ejecutarse nada.

**Para terminar**, desde `infra/falco`: `docker compose down`.

## Panel web (opcional)

[Falcosidekick UI](https://github.com/falcosecurity/falcosidekick-ui) muestra las mismas alertas en el navegador, con gráficos y filtros. Desde `infra/falco`:

```bash
docker compose -f docker-compose.yml -f docker-compose.ui.yml up -d
```

Abre <http://localhost:2802> y repite los pasos 3 a 5. El panel se actualiza cada 10 segundos. En **Events** está el detalle de cada alerta.

- Con el panel encendido, `docker compose logs -f falco` muestra las alertas en JSON. Para volver al texto normal, apaga el panel y enciende solo Falco (paso 1).
- No pide contraseña, así que solo se puede abrir desde la misma PC.
- Para apagarlo: `docker compose -f docker-compose.yml -f docker-compose.ui.yml down`. Las alertas quedan guardadas; para borrarlas, añade `-v`.

## Permisos

Falco necesita ver el kernel, así que tiene más permisos que un contenedor común. No usa `privileged: true`: solo tres capacidades (`SYS_ADMIN`, `SYS_RESOURCE`, `SYS_PTRACE`). También accede al socket de Docker para saber el nombre de cada contenedor. Ese acceso equivale a controlar Docker, aunque el archivo se monte como solo lectura; por eso la imagen está fijada por digest.
