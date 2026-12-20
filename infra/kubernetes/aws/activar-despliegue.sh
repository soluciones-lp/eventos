#!/usr/bin/env bash
# Conecta un clúster recién creado con los pipelines de GitHub y pone la última versión de cada servicio.
#
#   bash infra/kubernetes/aws/activar-despliegue.sh
#
# Ejecútalo después de cada "kubectl apply -f infra/kubernetes/": los YAML indican una versión fija,
# que puede ser más antigua que la última que publicaron los pipelines. Se puede repetir.
set -euo pipefail

aqui="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cluster=entradasya
region=us-east-1
contexto="$(kubectl config current-context)"
case "$contexto" in
  *"$cluster.$region.eksctl.io") ;;
  *) echo "ERROR: kubectl apunta a \"$contexto\", no al clúster de AWS"; exit 1 ;;
esac
k() { kubectl --context "$contexto" -n entradasya "$@"; }

# 1. El rol de AWS de los pipelines entra al clúster con permisos limitados
cuenta="$(aws sts get-caller-identity --query Account --output text | tr -d '\r')"
rol="arn:aws:iam::$cuenta:role/EntradasYaDespliegue"
if aws eks describe-access-entry --region "$region" --cluster-name "$cluster" --principal-arn "$rol" >/dev/null 2>&1; then
  echo "Los pipelines ya tenían acceso al clúster"
else
  aws eks create-access-entry --region "$region" --cluster-name "$cluster" --principal-arn "$rol" \
    --kubernetes-groups entradasya-despliegue >/dev/null
  echo "Los pipelines ya pueden entrar al clúster"
fi
k apply -f - < "$aqui/permiso-despliegue.yaml"

# 2. La última versión de cada servicio cuyo pipeline terminó bien
for s in web auth events orders payments tickets notifications checkin; do
  commit="$(curl -fsS "https://api.github.com/repos/soluciones-lp/entradasya-$s/actions/workflows/ci.yml/runs?branch=develop&status=success&per_page=1" \
    | grep -oE '"head_sha": *"[0-9a-f]{40}"' | head -1 | grep -oE '[0-9a-f]{40}' || true)"
  [ -n "$commit" ] || { echo "AVISO: no se encontró la última versión de $s; se deja la actual"; continue; }
  k set image "deployment/$s" "$s=ghcr.io/soluciones-lp/entradasya-$s:$commit"
done
for s in web auth events orders payments tickets notifications checkin; do
  k rollout status "deployment/$s" --timeout=180s
done
echo "Listo. Desde ahora, cada push a develop que pase el pipeline se despliega solo."
