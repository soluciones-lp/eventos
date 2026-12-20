# Llevar un cambio a AWS

**¿Un push actualiza AWS?** No. El push publica la imagen nueva, pero el clúster sigue con la anterior hasta que alguien aplica el cambio.

```mermaid
flowchart LR
  P["Push a develop"] --> C["El pipeline revisa,<br/>construye, prueba y firma"]
  C --> G[("GitHub Packages:<br/>imagen nueva")]
  G --> Y["A mano: poner la versión<br/>nueva en el YAML"]
  Y --> K["A mano:<br/>kubectl apply"]
  K --> A["AWS usa la<br/>imagen nueva"]
```

Es así porque cada archivo de [infra/kubernetes/](../infra/kubernetes/README.md) indica la versión exacta de la imagen, por su commit:

```yaml
image: ghcr.io/soluciones-lp/entradasya-web:9a427bdf765bd2f3249bbd7e5751e704aece213b
```

## Qué falta después del push

| Si cambias… | Qué hace el push | Qué falta para verlo en AWS |
|---|---|---|
| La web o un servicio (rama `develop`) | Publica la imagen firmada | Poner la versión nueva y aplicarla |
| `infra/kubernetes/*.yaml` | Solo guarda el archivo | `kubectl apply` |
| `infra/kubernetes/aws/cluster.yaml` (las máquinas) | Solo guarda el archivo | Cambiarlo con `eksctl` o recrear el clúster |

## Actualizar un servicio

El ejemplo usa `web`. Los comandos se ejecutan en **Git Bash**, con el clúster [encendido](../infra/kubernetes/aws/encender-y-apagar.md).

**1. Haz push en `develop`** del repositorio del servicio y espera a que el pipeline termine en verde. Si falla, la imagen no existe.

**2. Copia el commit:**

```bash
cd "/d/diplomado/MODULO III/repos/entradasya-web"
git switch develop && git pull
git rev-parse HEAD
```

**3. Cambia la versión** en `infra/kubernetes/10-web.yaml`: en la línea `image:`, reemplaza el código que va después de los dos puntos por ese commit.

**4. Comprueba que estás en el clúster de AWS.** Debe terminar en `entradasya.us-east-1.eksctl.io`.

```bash
cd "/d/diplomado/MODULO III/proyecto"
kubectl config current-context
```

**5. Aplica el cambio y espera el resultado:**

```bash
kubectl apply -n entradasya -f infra/kubernetes/10-web.yaml
kubectl rollout status deployment/web -n entradasya
```

Termina con `successfully rolled out`.

**6. Sube el YAML a este repositorio**, para que quede registrado qué versión está en AWS.

## Casos particulares

- **`tickets` se corta unos segundos al actualizarse.** Su disco solo se conecta a una máquina, así que Kubernetes detiene el Pod viejo antes de arrancar el nuevo. En los demás servicios primero arranca el nuevo.
- **Solo cambió la configuración de Nginx** (el ConfigMap de `10-web.yaml`): Nginx no la recarga solo. Después de aplicarla, ejecuta `kubectl rollout restart deployment/web -n entradasya`.
- **Cambiaron las tablas de un servicio** (`sql/schema.sql`): aplicar los archivos no modifica una base que ya existe. Las tablas se crean solo la primera vez, cuando el disco está vacío.

## Si algo falla

| Qué se ve | Qué hacer |
|---|---|
| El Pod queda en `ImagePullBackOff` | El commit está mal copiado, el pipeline no terminó o venció el token de GitHub |
| El `rollout status` no termina | Mira el error con `kubectl logs deployment/web -n entradasya` |
| La versión nueva no funciona | Vuelve a la anterior con `kubectl rollout undo deployment/web -n entradasya`, y deja también la versión anterior en el YAML |

## ¿Por qué no es automático?

Se podría hacer con un pipeline que actualice AWS después de publicar. No lo hicimos por dos motivos:

- **El clúster no está siempre encendido.** Se crea para la demostración y después se borra, para no pagar de más. El despliegue fallaría cada vez que esté apagado.
- **Se necesitaría dar a GitHub un permiso en la cuenta de AWS.**

En resumen: la construcción, las pruebas y la firma son automáticas. El despliegue se aprueba a mano, con una versión exacta, y así siempre se sabe qué está corriendo.
