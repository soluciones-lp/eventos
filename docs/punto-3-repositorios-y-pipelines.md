# Punto 3. 8 repositorios y 8 pipelines

**Qué se pidió:** un repositorio por servicio, un pipeline para cada uno que se ejecute al hacer push en la rama `develop`, y que cada pipeline genere sus artifacts.

**Resultado:** 8 repositorios públicos en la organización `soluciones-lp`, cada uno con su pipeline de GitHub Actions y 4 artifacts por ejecución.

## Los repositorios

[web](https://github.com/soluciones-lp/entradasya-web) · [auth](https://github.com/soluciones-lp/entradasya-auth) · [events](https://github.com/soluciones-lp/entradasya-events) · [orders](https://github.com/soluciones-lp/entradasya-orders) · [payments](https://github.com/soluciones-lp/entradasya-payments) · [tickets](https://github.com/soluciones-lp/entradasya-tickets) · [notifications](https://github.com/soluciones-lp/entradasya-notifications) · [checkin](https://github.com/soluciones-lp/entradasya-checkin)

Cada uno tiene dos ramas:

| Rama | Para qué |
|---|---|
| `develop` | Donde se trabaja. Cada push ejecuta el pipeline |
| `main` | La versión estable |

Este repositorio, `eventos`, guarda lo que comparten: contratos, Docker Compose, despliegue y documentos. No tiene rama `develop`.

## Qué hace el pipeline

Está en `.github/workflows/ci.yml` de cada repositorio y tiene tres trabajos. Si uno falla, los siguientes no se ejecutan.

| Trabajo | Qué hace |
|---|---|
| `seguridad` | Pasa los scanners al código ([punto 7](punto-7-scanners.md)) |
| `ci` | Construye la imagen, la escanea, la arranca y comprueba que responde |
| `publicar` | Publica esa misma imagen en GitHub Packages y la firma ([punto 8](punto-8-firma-compose-y-falco.md)) |

```mermaid
flowchart TD
  P["Push a develop"] --> S["1. seguridad"]
  S -->|Pasa| C["2. ci"]
  C -->|Pasa| PU["3. publicar"]
  PU --> G[("GitHub Packages:<br/>imagen firmada")]
  S -.->|Guarda| A1["Artifact:<br/>seguridad-codigo"]
  C -.->|Guarda| A2["Artifacts: imagen,<br/>paquete y seguridad-imagen"]
```

GitHub presta una máquina Linux nueva a cada trabajo y la borra al terminar. Por eso los archivos que hay que conservar se guardan como artifacts.

Lo que activa el pipeline:

```yaml
on:
  push:
    branches: [develop]
  workflow_dispatch:   # botón "Run workflow" en la pestaña Actions
```

## Los artifacts

Un artifact es un archivo que el pipeline guarda para descargarlo después.

| Artifact (ejemplo: auth) | Contenido | Duración |
|---|---|---|
| `auth-imagen` | La imagen Docker comprimida | 1 día |
| `auth-paquete` | El servicio listo para instalar | 7 días |
| `auth-seguridad-codigo` | Reportes de los scanners del código | 7 días |
| `auth-seguridad-imagen` | Reporte del scanner de la imagen | 7 días |

La imagen dura menos porque es la que más pesa y el espacio de GitHub es limitado. La copia publicada en GitHub Packages no vence con el artifact.

## Cómo comprobarlo

1. Abre un repositorio, por ejemplo [entradasya-auth](https://github.com/soluciones-lp/entradasya-auth/actions), y entra en **Actions**.
2. Abre la ejecución más reciente: se ven los tres trabajos.
3. Al final de la página están los **Artifacts**.
4. Para ejecutarlo sin hacer cambios: **CI auth → Run workflow**, rama `develop`. Tarda unos 4 minutos.

Para usar la imagen descargada, descomprime el `.zip` y cárgala:

```bash
docker load -i auth-imagen.tar.gz
```

## Cómo llega un cambio a Kubernetes

```mermaid
flowchart LR
  D["Push a develop"] --> P["Pipeline del servicio"]
  P --> G[("GitHub Packages:<br/>imagen firmada")]
  G --> Y["Se pone la versión<br/>nueva en el YAML"]
  Y --> K["kubectl apply"]
  K --> A["Clúster de AWS"]
```

El pipeline termina al publicar la imagen. El despliegue en AWS se hace a mano, indicando la versión exacta: los pasos están en [actualizar-aws.md](actualizar-aws.md).

Los trabajos corren en las máquinas de GitHub, no en una nuestra. Por eso los repositorios pueden ser públicos sin riesgo para nuestros equipos.
