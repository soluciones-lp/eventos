#!/usr/bin/env bash
# Carga los datos de la demostración: tres cuentas y un evento publicado.
#
#   bash infra/kubernetes/datos-de-prueba.sh                          (la web del clúster activo)
#   bash infra/kubernetes/datos-de-prueba.sh http://localhost:8088    (otra dirección, como Docker Compose)
#
# Usa las mismas peticiones que la web, no escribe en la base de datos. Se puede repetir: lo que ya existe
# no se duplica. SOLO para pruebas: la contraseña es conocida. Se puede cambiar con la variable CLAVE.
set -euo pipefail

clave="${CLAVE:-demo12345}"
web="${1:-}"
if [ -z "$web" ]; then
  direccion="$(kubectl get service web -n entradasya -o jsonpath='{.status.loadBalancer.ingress[0].hostname}{.status.loadBalancer.ingress[0].ip}')"
  [ -n "$direccion" ] || { echo "ERROR: la web todavía no tiene dirección pública. Espera unos minutos y repite"; exit 1; }
  web="http://$direccion"
fi
web="${web%/}"
echo "Web: $web"

# pedir METODO RUTA [TOKEN]: envía el JSON que recibe por la entrada. Deja el código en $codigo y la respuesta en $cuerpo
pedir() {
  local respuesta opciones=(-sS -m 30 -X "$1" -H 'content-type: application/json' -w '\n%{http_code}')
  if [ -n "${3:-}" ]; then opciones+=(-H "authorization: Bearer $3"); fi
  respuesta="$(curl "${opciones[@]}" --data-binary @- "$web/api$2")"
  codigo="${respuesta##*$'\n'}"
  cuerpo="${respuesta%$'\n'*}"
}
campo() { grep -oE "\"$1\": *\"[^\"]+\"" <<< "$cuerpo" | head -1 | sed -E 's/^[^:]+: *"(.*)"$/\1/'; }
falla() { echo "ERROR: $1 (código $codigo): $cuerpo"; exit 1; }

# La dirección de AWS puede tardar unos minutos en responder la primera vez
for intento in $(seq 30); do
  if curl -fsS -m 10 -o /dev/null "$web/api/events" 2>/dev/null; then break; fi
  [ "$intento" -lt 30 ] || { echo "ERROR: $web no responde"; exit 1; }
  if [ "$intento" = 1 ]; then echo "Esperando a que la web responda..."; fi
  sleep 10
done

# 1. Las cuentas
for rol in organizador cliente portero; do
  pedir POST /auth/register <<< "{\"name\":\"${rol^} Demo\",\"email\":\"$rol@demo.com\",\"password\":\"$clave\",\"role\":\"$rol\"}"
  case "$codigo" in
    201) echo "Cuenta $rol@demo.com creada" ;;
    409) echo "Cuenta $rol@demo.com ya existía" ;;
    *) falla "no se pudo crear la cuenta $rol@demo.com" ;;
  esac
  pedir POST /auth/login <<< "{\"email\":\"$rol@demo.com\",\"password\":\"$clave\"}"
  [ "$codigo" = 200 ] || falla "no se pudo iniciar sesión con $rol@demo.com"
  if [ "$rol" = organizador ]; then token="$(campo token)"; fi
done

# 2. El evento, publicado
nombre="Noche de Música Boliviana"
cartelera="$(curl -fsS -m 30 "$web/api/events")"
if grep -qF "$nombre" <<< "$cartelera"; then
  echo "Evento \"$nombre\" ya existía"
else
  pedir POST /events "$token" <<JSON
{"name":"$nombre",
 "description":"Evento de prueba para la presentación de EntradasYa. Música en vivo con grupos locales.",
 "date":"2027-02-13T20:00:00-04:00",
 "venue":"Teatro al Aire Libre, La Paz",
 "sectors":[{"name":"VIP","price":250,"capacity":50},{"name":"General","price":80,"capacity":300}]}
JSON
  [ "$codigo" = 201 ] || falla "no se pudo crear el evento"
  evento="$(campo eventId)"
  pedir POST "/events/$evento/publish" "$token" <<< ""
  [ "$codigo" = 200 ] || falla "no se pudo publicar el evento"
  echo "Evento \"$nombre\" creado y publicado"
fi
echo "Listo. Entra con cualquiera de las tres cuentas; la contraseña es la misma."
