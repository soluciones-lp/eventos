# Encender y apagar EntradasYa en AWS

EKS no se puede pausar: mientras el clúster exista, AWS cobra (unos 0,23 USD por hora). Por eso se **borra** al terminar y se **vuelve a crear** cuando haga falta.

| | Tiempo | Qué pasa con los datos |
|---|---|---|
| Apagar (borrar) | unos 15 minutos | Se pierden: cuentas, eventos y entradas |
| Encender (crear) | unos 25 minutos | La base empieza vacía y la dirección pública cambia |

**Antes de empezar**, abre **Git Bash** y entra en la carpeta del proyecto. Todos los comandos se ejecutan desde ahí:

```bash
cd "/d/diplomado/MODULO III/proyecto"
```

Si estás en PowerShell (la línea empieza por `PS`), entra primero en Git Bash:

```powershell
& "C:\Program Files\Git\bin\bash.exe"
```

---

## Apagar

**1. Comprueba que estás en el clúster de AWS.** Debe terminar en `entradasya.us-east-1.eksctl.io`. Si dice otra cosa, no sigas.

```bash
kubectl config current-context
```

**2. Borra la aplicación.** También elimina el balanceador y los discos.

```bash
kubectl delete namespace entradasya
kubectl get pv
```

Sigue cuando el segundo responda `No resources found`. Si no, espera un minuto y repítelo.

**3. Borra el clúster.** Tarda unos 10 minutos y repite `waiting for CloudFormation stack`; es normal. No cierres la ventana.

```bash
eksctl delete cluster -f infra/kubernetes/aws/cluster.yaml --disable-nodegroup-eviction --wait
```

**4. Comprueba que no quede nada cobrando.** Las tres listas deben salir vacías, o sin nada de EntradasYa si usas la cuenta para otros proyectos.

```bash
aws eks list-clusters --region us-east-1
aws elb describe-load-balancers --region us-east-1 --query "LoadBalancerDescriptions[].LoadBalancerName"
aws ec2 describe-volumes --region us-east-1 --query "Volumes[].VolumeId"
```

---

## Encender

Necesitas el token de GitHub con permiso `read:packages`. Si venció, crea otro en **Settings → Developer settings → Personal access tokens → Tokens (classic)**.

**1. Crea el clúster.** Tarda unos 15-20 minutos.

```bash
eksctl create cluster -f infra/kubernetes/aws/cluster.yaml
```

**2. Comprueba la conexión y crea el tipo de disco.** El primer comando debe terminar en `entradasya.us-east-1.eksctl.io`, y el segundo, mostrar una máquina en `Ready`.

```bash
kubectl config current-context
kubectl get nodes
kubectl apply -f infra/kubernetes/aws/disco.yaml
```

**3. Escribe tu usuario y el token.** Ejecuta la segunda línea sola, pega el token con clic derecho y pulsa Enter. No se ve nada mientras lo pegas.

```bash
export GHCR_USER=tu-usuario-de-github
read -rs GHCR_TOKEN && export GHCR_TOKEN
```

Para comprobarlo sin mostrarlo, esto debe responder `ghp_ 40`:

```bash
echo "${GHCR_TOKEN:0:4} ${#GHCR_TOKEN}"
```

**4. Prepara el clúster.** Debe aparecer `secret/ghcr created`, sin ningún `AVISO`, y terminar con `Listo`.

```bash
bash infra/kubernetes/preparar.sh
unset GHCR_TOKEN
```

**5. Despliega.** Espera a que los 11 Pods digan `1/1 Running` y sal con Ctrl + C.

```bash
kubectl apply -n entradasya -f infra/kubernetes/
kubectl get pods -n entradasya -w
```

**6. Activa el despliegue automático.** Da acceso a los pipelines de GitHub y pone la última versión de cada servicio. Termina con `Listo`.

```bash
bash infra/kubernetes/aws/activar-despliegue.sh
```

**7. Obtén la dirección pública.** Está en la columna `EXTERNAL-IP`. La web puede tardar unos minutos en abrir.

```bash
kubectl get service web -n entradasya
```

**8. Pon esa dirección en los correos.**

```bash
kubectl set env deployment/notifications -n entradasya WEB_URL=http://LA-DIRECCION
```

**9. Carga los datos de prueba.** La base empieza vacía. Este script crea tres cuentas y un evento publicado, con las mismas peticiones que hace la web. Termina con `Listo`.

```bash
bash infra/kubernetes/datos-de-prueba.sh
```

| Cuenta | Contraseña |
|---|---|
| `organizador@demo.com` | `demo12345` |
| `cliente@demo.com` | `demo12345` |
| `portero@demo.com` | `demo12345` |

El evento es "Noche de Música Boliviana", con los sectores VIP (250 BOB, 50 cupos) y General (80 BOB, 300 cupos). La web es pública y la contraseña es conocida: no uses datos reales.

Abre la dirección con `http://`. Si Chrome avisa de que el sitio no es seguro, elige continuar.

---

## Cuando ya no se vaya a usar más

Después de apagar, quita el permiso de EKS y borra el token en GitHub:

```bash
aws iam delete-user-policy --user-name TU_USUARIO_DE_AWS --policy-name EntradasYaEKS
```

## Si algo falla

| Mensaje | Qué hacer |
|---|---|
| `open infra/kubernetes/aws/cluster.yaml: El sistema no puede encontrar la ruta` | Estás en otra carpeta. Vuelve a la del proyecto con el `cd` del principio |
| `export: El término 'export' no se reconoce` | Estás en PowerShell. Entra en Git Bash |
| Pods en `ImagePullBackOff` | El token no es válido. Repite los pasos 3 y 4 de Encender, y luego `kubectl rollout restart deployment -n entradasya` |
| El clúster lleva más de 30 minutos creándose | Mira [Problemas encontrados](README.md#problemas-encontrados) |
