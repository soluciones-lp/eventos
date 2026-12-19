#!/usr/bin/env bash
# Crea en el clúster lo que no puede estar en los YAML: contraseñas, acceso a las imágenes y tablas.
#
#   bash infra/kubernetes/preparar.sh
#
# Usa el clúster activo de kubectl ("kubectl config current-context"), o el de la variable CONTEXTO.
# Se puede repetir: no cambia las contraseñas que ya existen.
# Para el acceso a las imágenes privadas, define antes GHCR_USER y GHCR_TOKEN (ver README).
set -euo pipefail

aqui="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repos="${REPOS_DIR:-$aqui/../../../repos}"
contexto="${CONTEXTO:-$(kubectl config current-context)}"
k() { kubectl --context "$contexto" "$@"; }
ns=entradasya
servicios_con_base="auth events orders payments tickets checkin"
echo "Clúster: $contexto"

for s in $servicios_con_base; do
  [ -f "$repos/entradasya-$s/sql/schema.sql" ] || { echo "ERROR: falta el repositorio entradasya-$s en $repos"; exit 1; }
done

k get namespace "$ns" >/dev/null 2>&1 || k create namespace "$ns"

# 1. Contraseñas al azar. Solo la primera vez: PostgreSQL guarda las que recibió al crearse.
if k -n "$ns" get secret entradasya-secretos >/dev/null 2>&1; then
  echo "secret/entradasya-secretos ya existe: no se cambia"
else
  {
    printf 'apiVersion: v1\nkind: Secret\nmetadata: { name: entradasya-secretos, namespace: %s }\nstringData:\n' "$ns"
    for clave in JWT_SECRET INTERNAL_API_KEY POSTGRES_PASSWORD; do echo "  $clave: \"$(openssl rand -hex 24)\""; done
    for s in $servicios_con_base; do echo "  ${s^^}_DB_PASSWORD: \"$(openssl rand -hex 24)\""; done
  } | k create -f -
fi

# 2. Permiso para descargar las imágenes privadas de ghcr.io
if [ -n "${GHCR_USER:-}" ] && [ -n "${GHCR_TOKEN:-}" ]; then
  auth="$(printf '%s:%s' "$GHCR_USER" "$GHCR_TOKEN" | base64 | tr -d '\n')"
  k apply -f - <<YAML
apiVersion: v1
kind: Secret
metadata: { name: ghcr, namespace: $ns }
type: kubernetes.io/dockerconfigjson
stringData:
  .dockerconfigjson: '{"auths":{"ghcr.io":{"auth":"$auth"}}}'
YAML
elif ! k -n "$ns" get secret ghcr >/dev/null 2>&1; then
  echo "AVISO: sin GHCR_USER y GHCR_TOKEN, el clúster no podrá descargar las imágenes privadas"
fi

# 3. Los scripts que crean las bases y las tablas, los mismos que usa Docker Compose
tablas=()
for s in $servicios_con_base; do tablas+=("--from-file=$s.sql=$repos/entradasya-$s/sql/schema.sql"); done
k -n "$ns" create configmap postgres-tablas "${tablas[@]}" --dry-run=client -o yaml | k apply -f -
k -n "$ns" create configmap postgres-inicio --from-file="$aqui/../docker/postgres" --dry-run=client -o yaml | k apply -f -

echo "Listo. Ahora: kubectl apply -n $ns -f infra/kubernetes/"
