# EntradasYa en Kubernetes

Los 8 servicios, PostgreSQL y Mailpit en un clúster de Kubernetes. Sirve para AKS, EKS, GKE o el clúster local de Docker Desktop.

```
 Internet ──► web (LoadBalancer, 2 réplicas)
                │   todo lo demás es ClusterIP: solo se ve dentro del clúster
                ├─► auth ─────┐
                ├─► events ───┤
                ├─► orders ───┼─► postgres (StatefulSet + disco)
                │     └─► events, payments, tickets, notifications ─► mailpit
                ├─► tickets ──┤   (+ disco para los PDF)
                └─► checkin ──┘
```

| Archivo | Recursos |
|---|---|
| [01-postgres.yaml](01-postgres.yaml) | StatefulSet con disco y Service |
| [02-mailpit.yaml](02-mailpit.yaml) | Deployment y Service |
| `03` a `09` | Un Deployment y un Service por servicio. `07-tickets` añade el disco de los PDF |
| [10-web.yaml](10-web.yaml) | Deployment, configuración de Nginx y Service público |
| [aws/](aws/README.md) | Crear y borrar el clúster en AWS (EKS) |
| [preparar.sh](preparar.sh) | Crea contraseñas, acceso a las imágenes y scripts de la base de datos |
| [datos-de-prueba.sh](datos-de-prueba.sh) | Crea tres cuentas y un evento para la demostración |

## Desplegar

Para crear el clúster en AWS, empieza por [aws/README.md](aws/README.md).

Necesitas `kubectl` conectado al clúster, un disco por defecto (`kubectl get storageclass` debe mostrar uno marcado `(default)`) y los 8 repositorios clonados en `../repos` ([Paso 3 de infra/docker](../docker/README.md)). Los comandos son para Git Bash o Linux, desde la raíz del proyecto.

**1. Comprueba a qué clúster estás conectado.**

```bash
kubectl config current-context
kubectl get nodes
```

**2. Crea un token para descargar las imágenes.** Los repositorios son públicos, pero las imágenes siguen siendo privadas. En GitHub: **Settings → Developer settings → Personal access tokens → Tokens (classic)**, solo con el permiso `read:packages`. Escríbelo así, para que no quede en el historial:

```bash
export GHCR_USER=tu-usuario-de-github
read -rs GHCR_TOKEN && export GHCR_TOKEN     # pega el token y pulsa Enter (no se ve)
```

**3. Prepara y despliega.**

```bash
bash infra/kubernetes/preparar.sh
kubectl apply -n entradasya -f infra/kubernetes/
kubectl get pods -n entradasya -w            # espera a que todos digan 1/1 Running; sal con Ctrl+C
```

Durante el primer minuto es normal ver `0/1`: los servicios esperan a PostgreSQL.

**4. Abre la web.** La dirección está en la columna `EXTERNAL-IP` y puede tardar unos minutos:

```bash
kubectl get service web -n entradasya
```

**5. Pon esa dirección en los correos** (enlace "Mis entradas"). Hay que repetirlo si se vuelve a aplicar `08-notifications.yaml`:

```bash
kubectl set env deployment/notifications -n entradasya WEB_URL=http://LA-DIRECCION
```

**6. Carga los datos de prueba (opcional).** Crea tres cuentas y un evento publicado; están en la [guía de AWS](aws/encender-y-apagar.md#encender). Si abres la web con `port-forward`, añade la dirección al final, por ejemplo `http://localhost:8090`.

```bash
bash infra/kubernetes/datos-de-prueba.sh
```

**Ver los correos.** Mailpit no es público. Este comando lo abre solo para tu PC, en http://localhost:8026:

```bash
kubectl port-forward -n entradasya service/mailpit 8026:8025
```

## Demostraciones

| Qué mostrar | Comando (añade `-n entradasya`) |
|---|---|
| Solo `web` tiene dirección externa | `kubectl get services` |
| Kubernetes repone un Pod borrado | `kubectl delete pod -l app=auth` y luego `kubectl get pods` |
| Los datos no se pierden | `kubectl delete pod postgres-0`, espera y vuelve a iniciar sesión |
| Escalar un servicio | `kubectl scale deployment/web --replicas=3` |
| Registros de un servicio | `kubectl logs deployment/orders` |

## Decisiones

- **Contraseñas en un Secret.** `preparar.sh` las genera al azar dentro del clúster; no están en ningún archivo.
- **Imágenes con la etiqueta del commit**, no `develop`. Se sabe qué versión corre y se puede volver a la anterior. En AWS, los pipelines ponen la versión nueva solos ([actualizar-aws.md](../../docs/actualizar-aws.md)).
- **`readinessProbe` usa `/health`, `livenessProbe` no.** `/health` también comprueba la base de datos. Si decidiera los reinicios, una caída de PostgreSQL reiniciaría todos los servicios sin arreglar nada.
- **Nginx con otra configuración.** La de la imagen usa el DNS interno de Docker, que en Kubernetes no existe. Un ConfigMap la reemplaza sin cambiar la imagen.
- **PostgreSQL con una sola réplica.** Tiene disco propio, pero no respaldo automático. Para un sistema real convendría un servicio administrado de la nube.

## Limitaciones

- **La cámara del check-in no funcionará con la dirección pública.** Los navegadores solo la permiten con HTTPS o en `localhost`. El portero puede escribir el código. Para mostrar la cámara, abre http://localhost:8090 después de `kubectl port-forward -n entradasya service/web 8090:80`.
- **La web pública va por HTTP, sin cifrar.** Usa solo cuentas y datos de prueba. Chrome puede avisar de que el sitio no es seguro: escribe la dirección con `http://` y elige continuar.

## Quitar todo

```bash
kubectl delete namespace entradasya
```

**Borra también la base de datos y los PDF.** En la nube, hazlo antes de eliminar el clúster, para que no queden discos ni balanceadores cobrando.

## Problemas frecuentes

- **`ImagePullBackOff`:** el clúster no puede descargar las imágenes. Revisa el token y repite los pasos 2 y 3.
- **Pods en `Pending`:** falta espacio en los nodos o no hay disco por defecto. Mira el motivo con `kubectl describe pod NOMBRE -n entradasya`.
- **`EXTERNAL-IP` en `<pending>`:** en la nube, espera unos minutos. En Docker Desktop ocurre si el puerto 80 está ocupado (XAMPP); usa `kubectl port-forward -n entradasya service/web 8090:80`.
