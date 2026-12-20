#!/usr/bin/env bash
# Crea en AWS el permiso con el que los pipelines de GitHub despliegan. Se ejecuta UNA sola vez
# por cuenta (no depende del clúster) y se puede repetir: deja todo igual o lo actualiza.
#
#   bash infra/kubernetes/aws/rol-despliegue.sh
#
# No guarda claves en GitHub: cada pipeline demuestra quién es (OIDC) y recibe un permiso temporal.
set -euo pipefail

rol=EntradasYaDespliegue
cluster=entradasya
region=us-east-1
emisor=token.actions.githubusercontent.com
# GitHub identifica cada repositorio por su nombre y un número fijo. Si se borra uno y se crea otro
# con el mismo nombre, el número cambia y AWS lo rechaza. Para verlo:
#   gh api repos/soluciones-lp/entradasya-web/actions/oidc/customization/sub
org="soluciones-lp@358447485"
repos="web@1503579898 auth@1503578752 events@1503580035 orders@1503580145
       payments@1503580288 tickets@1503580427 notifications@1503580557 checkin@1503580685"

cuenta="$(aws sts get-caller-identity --query Account --output text | tr -d '\r')"
proveedor="arn:aws:iam::$cuenta:oidc-provider/$emisor"

# 1. AWS confía en las identidades que emite GitHub Actions
if aws iam get-open-id-connect-provider --open-id-connect-provider-arn "$proveedor" >/dev/null 2>&1; then
  echo "La conexión con GitHub ya existe"
else
  aws iam create-open-id-connect-provider --url "https://$emisor" --client-id-list sts.amazonaws.com >/dev/null
  echo "Conexión con GitHub creada"
fi

# 2. Quién puede usar el rol: solo estos 8 repositorios y solo desde la rama develop
lista=""
for r in $repos; do lista+="\"repo:$org/entradasya-$r:ref:refs/heads/develop\","; done
confianza='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Federated":"'"$proveedor"'"},
  "Action":"sts:AssumeRoleWithWebIdentity","Condition":{"StringEquals":{
  "'$emisor':aud":"sts.amazonaws.com","'$emisor':sub":['${lista%,}']}}}]}'

if aws iam get-role --role-name "$rol" >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "$rol" --policy-document "$confianza"
  echo "Rol $rol actualizado"
else
  aws iam create-role --role-name "$rol" --assume-role-policy-document "$confianza" \
    --description "Los pipelines de EntradasYa actualizan los servicios en EKS" >/dev/null
  echo "Rol $rol creado"
fi

# 3. Qué puede hacer en AWS: solo consultar este clúster. Lo que puede hacer DENTRO del clúster
#    está en permiso-despliegue.yaml.
aws iam put-role-policy --role-name "$rol" --policy-name VerCluster --policy-document \
  '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"eks:DescribeCluster","Resource":"arn:aws:eks:'"$region:$cuenta"':cluster/'"$cluster"'"}]}'

echo "Listo. Guarda este valor como secreto AWS_ROL en cada repositorio:"
echo "  arn:aws:iam::$cuenta:role/$rol"
