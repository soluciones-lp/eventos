# Llevar un cambio a AWS

**¿Un push actualiza AWS?** Sí, si es en la rama `develop` de un servicio y el clúster está encendido. El cambio solo llega si pasa los scanners, las pruebas y la firma.

```mermaid
flowchart TD
  P["Push a develop"] --> S["1. seguridad:<br/>Semgrep, Gitleaks y Grype"]
  S -->|Pasa| C["2. ci:<br/>construye, escanea y prueba"]
  C -->|Pasa| U["3. publicar:<br/>publica y firma la imagen"]
  U --> Q{"¿El clúster está<br/>encendido?"}
  Q -->|No| N["Termina en verde,<br/>sin desplegar"]
  Q -->|Sí| D["4. desplegar:<br/>pone la imagen nueva"]
  D --> R{"¿Arrancó?"}
  R -->|Sí| OK["Los usuarios ven<br/>la versión nueva"]
  R -->|No| V["Vuelve a la anterior<br/>y el pipeline queda en rojo"]
```

Si falla un trabajo, los siguientes no se ejecutan.

| Si cambias… | ¿Se despliega solo? |
|---|---|
| La web o un servicio, en `develop` | **Sí** |
| `infra/kubernetes/*.yaml` | No: hay que aplicarlo a mano (ver abajo) |
| `infra/kubernetes/aws/cluster.yaml` (las máquinas) | No: se cambia con `eksctl` o se recrea el clúster |

## Cómo entra GitHub en AWS

No hay ninguna clave de AWS guardada en GitHub.

```mermaid
sequenceDiagram
  participant P as Pipeline
  participant G as GitHub
  participant A as AWS
  participant K as Clúster
  P->>G: ¿Quién soy?
  G-->>P: Identidad: repositorio y rama
  P->>A: Presenta esa identidad
  Note over A: ¿Es uno de los 8 repositorios,<br/>en la rama develop?
  A-->>P: Permiso temporal
  P->>K: Actualiza su servicio
```

El permiso está limitado en dos lugares:

| Dónde | Qué puede hacer |
|---|---|
| En AWS: rol `EntradasYaDespliegue` | Solo consultar este clúster |
| En Kubernetes: [permiso-despliegue.yaml](../infra/kubernetes/aws/permiso-despliegue.yaml) | Solo actualizar los 8 servicios. No puede leer los Secrets, borrar recursos ni tocar la base de datos |

Un pull request de otra persona no puede desplegar: AWS solo acepta la rama `develop` de nuestros repositorios.

## Configurarlo

**Una sola vez por cuenta de AWS:** [rol-despliegue.sh](../infra/kubernetes/aws/rol-despliegue.sh) crea el rol. El valor que muestra al final se guarda en cada repositorio como el secreto `AWS_ROL`.

**Cada vez que se crea el clúster:** [activar-despliegue.sh](../infra/kubernetes/aws/activar-despliegue.sh) da acceso a los pipelines y pone la última versión de cada servicio. Es un paso de [encender-y-apagar.md](../infra/kubernetes/aws/encender-y-apagar.md).

## Comprobarlo

1. Haz un cambio visible en `entradasya-web` y súbelo a `develop`.
2. En **Actions**, espera a que terminen los cuatro trabajos.
3. Recarga la web pública. Para ver qué versión corre:

```bash
kubectl get deployment web -n entradasya -o jsonpath='{.spec.template.spec.containers[0].image}'
```

## Cambiar los archivos de Kubernetes

Desde **Git Bash**, en la carpeta del proyecto y conectado al clúster de AWS:

```bash
kubectl apply -n entradasya -f infra/kubernetes/10-web.yaml
bash infra/kubernetes/aws/activar-despliegue.sh
```

El segundo comando hace falta porque los YAML indican una versión fija de la imagen: al aplicarlos, el servicio vuelve a esa versión, que puede ser antigua.

- **Si cambió la configuración de Nginx** en `10-web.yaml`, ejecuta además `kubectl rollout restart deployment/web -n entradasya`: Nginx no la recarga solo.
- **Si aplicaste `08-notifications.yaml`**, vuelve a poner la dirección pública en los correos (último paso de [Encender](../infra/kubernetes/aws/encender-y-apagar.md#encender)).

## Si algo falla

| Qué se ve | Qué hacer |
|---|---|
| `desplegar` avisa de que el clúster no está encendido | Es normal. La imagen queda publicada y se usará al encenderlo |
| `desplegar` dice `La versión nueva no arrancó` | La web sigue con la versión anterior. Revisa el error y vuelve a subir el cambio |
| `desplegar` falla con `Unauthorized` o `Forbidden` | Falta ejecutar `activar-despliegue.sh` en ese clúster |
| La versión nueva arranca, pero funciona mal | `kubectl rollout undo deployment/web -n entradasya`, y corrige el código en `develop` |

## Límites

- **Cada push a `develop` llega a los usuarios.** Los scanners y las pruebas no detectan todos los errores. En un sistema real se desplegaría desde `main`, después de una revisión.
- **`tickets` se corta unos segundos al actualizarse.** Su disco solo se conecta a una máquina, así que el Pod viejo se detiene antes de arrancar el nuevo. Los demás servicios arrancan primero el nuevo.
- **Los cambios en las tablas (`sql/schema.sql`) no se aplican** a una base que ya existe. Las tablas se crean solo la primera vez.
