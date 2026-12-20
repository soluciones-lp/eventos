# El clúster en AWS (EKS)

Crea un clúster pequeño para la demostración. **Cuesta unos 0,23 USD por hora mientras exista**, aunque nadie lo use (estimación: administración del clúster, una máquina, balanceador y discos). Bórralo al terminar.

Para encenderlo y apagarlo paso a paso, sigue [encender-y-apagar.md](encender-y-apagar.md).

| Archivo | Qué es |
|---|---|
| [cluster.yaml](cluster.yaml) | El clúster: una máquina `m7i-flex.large` (2 CPU, 8 GB) en `us-east-1` |
| [disco.yaml](disco.yaml) | El tipo de disco por defecto; EKS no trae uno |
| [rol-despliegue.sh](rol-despliegue.sh) | Crea, una sola vez, el rol con el que despliegan los pipelines |
| [activar-despliegue.sh](activar-despliegue.sh) | Conecta un clúster nuevo con los pipelines y pone las últimas versiones |
| [permiso-despliegue.yaml](permiso-despliegue.yaml) | Lo que los pipelines pueden hacer dentro del clúster |
| [permisos-eks.json](permisos-eks.json) | El permiso de EKS para el usuario de AWS que crea el clúster |

Necesitas `aws` con sesión iniciada, `kubectl` y `eksctl` (`winget install eksctl.eksctl`). Los comandos son para Git Bash, desde la raíz del proyecto.

## Crear y desplegar

```bash
# 1. Solo si tu usuario no puede usar EKS
aws iam put-user-policy --user-name TU_USUARIO --policy-name EntradasYaEKS --policy-document file://infra/kubernetes/aws/permisos-eks.json

# 2. Crear el clúster (unos 15-20 minutos) y conectar kubectl
eksctl create cluster -f infra/kubernetes/aws/cluster.yaml
kubectl config current-context      # debe terminar en entradasya.us-east-1.eksctl.io

# 3. El tipo de disco
kubectl apply -f infra/kubernetes/aws/disco.yaml
```

Después sigue la [guía general](../README.md#desplegar) desde el paso 2: token, `preparar.sh` y `kubectl apply`. Al final, ejecuta `bash infra/kubernetes/aws/activar-despliegue.sh` para que los push a `develop` se desplieguen solos ([cómo funciona](../../../docs/actualizar-aws.md)).

## Borrar todo

En este orden. Si se borra primero el clúster, el balanceador y los discos pueden quedar en la cuenta y seguir cobrando.

```bash
kubectl config current-context      # comprueba que es el de AWS
kubectl delete namespace entradasya
kubectl get pv                      # sigue cuando responda "No resources found"
eksctl delete cluster -f infra/kubernetes/aws/cluster.yaml --disable-nodegroup-eviction --wait
aws iam delete-user-policy --user-name TU_USUARIO --policy-name EntradasYaEKS
```

Comprueba que no quede nada. Las tres respuestas deben salir sin recursos de EntradasYa:

```bash
aws eks list-clusters --region us-east-1
aws elb describe-load-balancers --region us-east-1 --query "LoadBalancerDescriptions[].LoadBalancerName"
aws ec2 describe-volumes --region us-east-1 --query "Volumes[].[VolumeId,State]"
```

## Problemas encontrados

- **La creación se queda en `waiting for CloudFormation stack ... nodegroup`.** El plan gratuito de AWS rechaza los tipos de máquina que no incluye, como `t3.medium`, y `eksctl` sigue esperando sin avisar. El motivo se ve así:
  ```bash
  aws autoscaling describe-scaling-activities --region us-east-1 --max-items 3 --query "Activities[].StatusMessage"
  ```
- **`SyncLoadBalancerFailed` con `AccessDenied` al crear `web`.** Apareció en los primeros segundos y se resolvió solo: Kubernetes lo reintenta.
