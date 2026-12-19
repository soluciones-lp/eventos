#!/usr/bin/env bash
# Instala o actualiza EntradasYa v1 completo en Ubuntu 24.04/26.04 (también en WSL).
# Se puede ejecutar varias veces: la segunda vez actualiza el código y reinicia los servicios,
# sin cambiar contraseñas ni borrar datos.
#
# Uso (como root):
#   sudo bash instalar.sh [proyecto] [repos]                    → instala o actualiza TODO
#   sudo bash instalar.sh --solo <servicio> [proyecto] [repos]  → actualiza solo ese servicio
#       <servicio>: auth | events | orders | payments | tickets | notifications | checkin | web
#       (requiere una instalación completa previa)
#   [proyecto]  carpeta de este repositorio. Por defecto, la que contiene este script.
#   [repos]     carpeta con los repositorios entradasya-<servicio>. Por defecto, "repos" junto al proyecto.
#
# Termina con error (código 1) si al final algún servicio no responde.
#
# Variables opcionales:
#   PUBLIC_URL   dirección con la que se abre la web (para el enlace del correo). Por defecto http://localhost
#   NODE_VERSION versión de Node.js a instalar desde nodejs.org. Por defecto 24.21.0
set -euo pipefail

# En WSL, el PATH incluye las carpetas de Windows (npm.exe, node.exe…). Se fija un PATH
# solo de Linux para no compilar con herramientas de Windows por accidente.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

SOLO=""
if [[ "${1:-}" == "--solo" ]]; then
  SOLO="${2:-}"
  shift 2 || true
fi
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="${1:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
REPOS="${2:-$SRC/../repos}"      # el código de cada servicio está en $REPOS/entradasya-<servicio>
PUBLIC_URL="${PUBLIC_URL:-http://localhost}"
NODE_VERSION="${NODE_VERSION:-24.21.0}"
MAILPIT_VERSION="v1.34.0"

APP=/opt/entradasya            # código y entornos de ejecución
ETC=/etc/entradasya            # variables de entorno y secretos (solo root y el usuario del servicio)
DATA=/var/lib/entradasya       # datos que no son de la base (PDF de las entradas)
WWW=/var/www/entradasya        # build de la web que sirve Nginx
SVC_USER=entradasya

DB_SERVICES=(auth events orders payments tickets checkin)
ALL_SERVICES=(auth events orders payments tickets notifications checkin)

paso() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
ok()   { printf '    \033[32m✔\033[0m %s\n' "$*"; }
aviso(){ printf '    \033[33m!\033[0m %s\n' "$*"; }
falla(){ printf '\033[31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || falla "ejecuta este script como root: sudo bash $0"
[[ -d "$SRC/infra/nginx" ]] || falla "no encuentro $SRC/infra/nginx. Pasa la carpeta del proyecto como primer argumento."
if [[ -n "$SOLO" ]]; then
  [[ " ${ALL_SERVICES[*]} web " == *" $SOLO "* ]] || falla "servicio desconocido: '$SOLO'. Usa: ${ALL_SERVICES[*]} web"
  for b in psql nginx go /usr/local/bin/node /usr/local/bin/mailpit; do
    command -v "$b" >/dev/null || falla "falta $b: ejecuta primero la instalación completa (sin --solo)"
  done
fi
# toca <servicio>: ¿este paso aplica? Siempre en la instalación completa; con --solo, solo para ese servicio.
toca() { [[ -z "$SOLO" || "$SOLO" == "$1" ]]; }
# Antes de cambiar nada, se comprueba que esté el código de todo lo que se va a instalar.
for s in "${ALL_SERVICES[@]}" web; do
  toca "$s" || continue
  [[ -f "$REPOS/entradasya-$s/Dockerfile" ]] || falla "falta el repositorio entradasya-$s en $REPOS. Clónalo ahí o pasa la carpeta como segundo argumento."
done

if [[ -n "$SOLO" ]]; then
  printf '\033[1mActualizando solo: %s\033[0m (desde %s)\n' "$SOLO" "$REPOS"
else

# ---------------------------------------------------------------------------
paso "1/9 Paquetes del sistema (PostgreSQL, Nginx, Go, Python)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq postgresql nginx golang-go python3-venv python3-pip rsync curl ca-certificates xz-utils >/dev/null
ok "$(psql --version | head -1) · nginx $(nginx -v 2>&1 | cut -d/ -f2) · $(go version | cut -d' ' -f3) · $(python3 --version)"

# ---------------------------------------------------------------------------
paso "2/9 Node.js $NODE_VERSION (desde nodejs.org: no está en los repositorios de Ubuntu)"
if [[ "$(/usr/local/bin/node --version 2>/dev/null)" != "v$NODE_VERSION" ]]; then
  tmp=$(mktemp -d)
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz" -o "$tmp/node.tar.xz"
  rm -rf /usr/local/lib/nodejs && mkdir -p /usr/local/lib/nodejs
  tar -xJf "$tmp/node.tar.xz" -C /usr/local/lib/nodejs --strip-components=1
  for b in node npm npx; do ln -sf "/usr/local/lib/nodejs/bin/$b" "/usr/local/bin/$b"; done
  rm -rf "$tmp"
fi
ok "node $(/usr/local/bin/node --version) · npm $(/usr/local/bin/npm --version)"

# ---------------------------------------------------------------------------
paso "3/9 Mailpit $MAILPIT_VERSION"
if ! /usr/local/bin/mailpit version 2>/dev/null | grep -q "$MAILPIT_VERSION"; then
  tmp=$(mktemp -d)
  curl -fsSL "https://github.com/axllent/mailpit/releases/download/$MAILPIT_VERSION/mailpit-linux-amd64.tar.gz" -o "$tmp/mailpit.tar.gz"
  tar -xzf "$tmp/mailpit.tar.gz" -C "$tmp" mailpit
  install -m 755 "$tmp/mailpit" /usr/local/bin/mailpit
  rm -rf "$tmp"
fi
ok "$(/usr/local/bin/mailpit version | head -1)"

fi  # fin de los pasos 1 a 3 (solo en la instalación completa)

# ---------------------------------------------------------------------------
paso "4/9 Usuario del sistema y carpetas"
id "$SVC_USER" &>/dev/null || useradd --system --home-dir "$APP" --shell /usr/sbin/nologin "$SVC_USER"
install -d -o "$SVC_USER" -g "$SVC_USER" -m 755 "$APP" "$DATA" "$DATA/tickets"
install -d -o root -g "$SVC_USER" -m 750 "$ETC" "$ETC/secrets"
install -d -m 755 "$WWW"
ok "usuario $SVC_USER · código en $APP · configuración en $ETC · PDF en $DATA/tickets"

# ---------------------------------------------------------------------------
paso "5/9 Copiar el código desde $REPOS"
# Lo que se genera en cada máquina (node_modules, .venv, binarios, .env de Windows) NO se copia.
EXCLUIR=(--exclude .git --exclude .github --exclude node_modules --exclude .venv --exclude __pycache__
         --exclude dist --exclude storage --exclude .env --exclude '*.exe' --exclude bin)
for s in "${ALL_SERVICES[@]}"; do
  toca "$s" || continue
  mkdir -p "$APP/servicios/$s"
  rsync -a --delete "${EXCLUIR[@]}" --exclude "/$s" "$REPOS/entradasya-$s/" "$APP/servicios/$s/"   # "/$s": binario de "go build"
  chown -R "$SVC_USER:$SVC_USER" "$APP/servicios/$s"
  ok "$s copiado"
done
if toca web; then ok "la web se copia en el paso 8"; fi

# ---------------------------------------------------------------------------
paso "6/9 Secretos y variables de entorno"
secreto() { python3 -c "import secrets; print(secrets.token_hex($1))"; }
leer_o_crear() {  # leer_o_crear <archivo> <bytes>: el secreto se genera una sola vez y se reutiliza
  [[ -s "$1" ]] || { secreto "$2" > "$1"; chmod 640 "$1"; chown root:"$SVC_USER" "$1"; }
  cat "$1"
}
JWT_SECRET=$(leer_o_crear "$ETC/secrets/jwt_secret" 32)
INTERNAL_API_KEY=$(leer_o_crear "$ETC/secrets/internal_api_key" 24)
declare -A DBPASS
for s in "${DB_SERVICES[@]}"; do DBPASS[$s]=$(leer_o_crear "$ETC/secrets/db_$s" 12); done

db_env() { printf 'DB_HOST=127.0.0.1\nDB_PORT=5432\nDB_NAME=%s_db\nDB_USER=%s_user\nDB_PASSWORD=%s\n' "$1" "$1" "${DBPASS[$1]}"; }
comunes() { printf 'LOG_LEVEL=info\nJWT_SECRET=%s\nINTERNAL_API_KEY=%s\n' "$JWT_SECRET" "$INTERNAL_API_KEY"; }
escribir_env() {  # escribir_env <servicio> < contenido
  local f="$ETC/$1.env"
  { echo "# Generado por instalar.sh. Se vuelve a generar en cada ejecución: no lo edites a mano."; cat; } > "$f"
  chmod 640 "$f"; chown root:"$SVC_USER" "$f"
}
{ echo "PORT=3001"; db_env auth; comunes; echo "JWT_EXPIRES_IN=24h"; } | escribir_env auth
{ echo "PORT=3002"; db_env events; comunes; } | escribir_env events
{ echo "PORT=3004"; db_env payments; comunes; } | escribir_env payments
{ echo "PORT=3005"; db_env tickets; comunes; echo "TICKETS_STORAGE_DIR=$DATA/tickets"; } | escribir_env tickets
{ echo "PORT=3006"; comunes; echo "SMTP_HOST=127.0.0.1"; echo "SMTP_PORT=1025"
  echo 'MAIL_FROM="EntradasYa <no-responder@entradasya.local>"'; echo "WEB_URL=$PUBLIC_URL"; } | escribir_env notifications
{ echo "PORT=3003"; db_env orders; comunes
  printf 'EVENTS_URL=http://127.0.0.1:3002\nEVENTS_TIMEOUT_MS=3000\nPAYMENTS_URL=http://127.0.0.1:3004\nPAYMENTS_TIMEOUT_MS=5000\n'
  printf 'TICKETS_URL=http://127.0.0.1:3005\nTICKETS_TIMEOUT_MS=10000\nNOTIFICATIONS_URL=http://127.0.0.1:3006\nNOTIFICATIONS_TIMEOUT_MS=3000\n'
} | escribir_env orders
{ echo "PORT=3007"; db_env checkin; comunes; printf 'TICKETS_URL=http://127.0.0.1:3005\nTICKETS_TIMEOUT_MS=3000\n'; } | escribir_env checkin
ok "archivos $ETC/<servicio>.env (permisos 640, legibles solo por root y $SVC_USER)"

# ---------------------------------------------------------------------------
paso "7/9 PostgreSQL: una base y un usuario por servicio"
systemctl enable --now postgresql >/dev/null 2>&1
as_pg() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -qAt "$@"; }
for s in "${DB_SERVICES[@]}"; do
  toca "$s" || continue
  if [[ -z "$(as_pg -c "SELECT 1 FROM pg_roles WHERE rolname='${s}_user'")" ]]; then
    as_pg -c "CREATE ROLE ${s}_user LOGIN PASSWORD '${DBPASS[$s]}'"
  else
    as_pg -c "ALTER ROLE ${s}_user PASSWORD '${DBPASS[$s]}'"   # por si se regeneró el secreto
  fi
  if [[ -z "$(as_pg -c "SELECT 1 FROM pg_database WHERE datname='${s}_db'")" ]]; then
    as_pg -c "CREATE DATABASE ${s}_db OWNER ${s}_user"
    as_pg -c "REVOKE ALL ON DATABASE ${s}_db FROM PUBLIC"
  fi
  # Las tablas se crean con el usuario del servicio, igual que en desarrollo (CREATE ... IF NOT EXISTS).
  if ! out=$(PGPASSWORD="${DBPASS[$s]}" psql -h 127.0.0.1 -U "${s}_user" -d "${s}_db" -v ON_ERROR_STOP=1 -q \
      -f "$APP/servicios/$s/sql/schema.sql" 2>&1); then
    echo "$out"; falla "no se pudieron crear las tablas de $s"
  fi
  ok "${s}_db"
done

# ---------------------------------------------------------------------------
paso "8/9 Dependencias y compilación (como el usuario $SVC_USER)"
como() { runuser -u "$SVC_USER" -- env HOME="$APP" PATH="$PATH" GOCACHE="$APP/.cache/go-build" GOPATH="$APP/go" bash -c "$1"; }
for s in auth notifications orders; do
  toca "$s" || continue
  como "cd '$APP/servicios/$s' && npm ci --omit=dev --no-audit --no-fund --loglevel=error" >/dev/null
  ok "$s: npm ci"
done
for s in events tickets; do
  toca "$s" || continue
  como "cd '$APP/servicios/$s' && python3 -m venv .venv && .venv/bin/pip install -q --disable-pip-version-check -r requirements.txt"
  ok "$s: .venv"
done
for s in payments checkin; do
  toca "$s" || continue
  # CGO_ENABLED=0: los servicios no usan C. Sin esto, si gcc está instalado pero falta libc6-dev,
  # la compilación falla con "fatal error: errno.h: No such file or directory".
  como "cd '$APP/servicios/$s' && mkdir -p bin && CGO_ENABLED=0 go build -o bin/$s ."
  ok "$s: go build"
done
# La web: VITE_USE_MOCKS=false se fija al compilar (las variables VITE_* quedan dentro del build).
if toca web; then
  mkdir -p "$APP/web"
  rsync -a --delete "${EXCLUIR[@]}" "$REPOS/entradasya-web/" "$APP/web/"
  chown -R "$SVC_USER:$SVC_USER" "$APP/web"
  como "cd '$APP/web' && npm ci --no-audit --no-fund --loglevel=error && VITE_USE_MOCKS=false VITE_REAL_SERVICES= npm run build --silent" >/dev/null
  rsync -a --delete "$APP/web/dist/" "$WWW/"
  ok "web compilada en $WWW"
fi

# ---------------------------------------------------------------------------
paso "9/9 Servicios de systemd y Nginx"
unidad() {  # unidad <nombre> <carpeta> <comando> [dependencias extra]
  cat > "/etc/systemd/system/entradasya-$1.service" <<EOF
[Unit]
Description=EntradasYa $1
After=network.target postgresql.service ${4:-}
Wants=postgresql.service

[Service]
User=$SVC_USER
Group=$SVC_USER
WorkingDirectory=$2
EnvironmentFile=$ETC/$1.env
ExecStart=$3
Restart=on-failure
RestartSec=3
# Los logs van a la consola → journalctl -u entradasya-$1

[Install]
WantedBy=multi-user.target
EOF
}
cat > /etc/systemd/system/entradasya-mailpit.service <<EOF
[Unit]
Description=EntradasYa Mailpit (correo de prueba)
After=network.target

[Service]
User=$SVC_USER
ExecStart=/usr/local/bin/mailpit --listen 0.0.0.0:8025 --smtp 127.0.0.1:1025
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF
S="$APP/servicios"
unidad auth          "$S/auth"          "/usr/local/bin/node src/index.js"
unidad notifications "$S/notifications" "/usr/local/bin/node src/index.js" "entradasya-mailpit.service"
unidad orders        "$S/orders"        "/usr/local/bin/node src/index.js"
unidad events        "$S/events"        "$S/events/.venv/bin/python -m app.main"
unidad tickets       "$S/tickets"       "$S/tickets/.venv/bin/python -m app.main"
unidad payments      "$S/payments"      "$S/payments/bin/payments"
unidad checkin       "$S/checkin"       "$S/checkin/bin/checkin"

systemctl daemon-reload
systemctl enable entradasya-mailpit "${ALL_SERVICES[@]/#/entradasya-}" >/dev/null 2>&1
if [[ -z "$SOLO" ]]; then
  systemctl restart entradasya-mailpit "${ALL_SERVICES[@]/#/entradasya-}"
  install -m 644 "$SRC/infra/nginx/entradasya.conf" /etc/nginx/sites-available/entradasya
  ln -sf /etc/nginx/sites-available/entradasya /etc/nginx/sites-enabled/entradasya
  rm -f /etc/nginx/sites-enabled/default
  nginx -t 2>&1 | sed 's/^/    /'
  systemctl enable nginx >/dev/null 2>&1
  systemctl reload nginx 2>/dev/null || systemctl restart nginx
elif [[ "$SOLO" != web ]]; then
  systemctl restart "entradasya-$SOLO"
  ok "entradasya-$SOLO reiniciado"
fi

# ---------------------------------------------------------------------------
paso "Comprobación"
declare -A PORT=([auth]=3001 [events]=3002 [orders]=3003 [payments]=3004 [tickets]=3005 [notifications]=3006 [checkin]=3007)
todo_ok=1
for s in "${ALL_SERVICES[@]}"; do
  toca "$s" || continue
  estado=000
  for _ in $(seq 1 20); do
    estado=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT[$s]}/health" || true)
    [[ $estado == 200 ]] && break; sleep 1
  done
  if [[ $estado == 200 ]]; then ok "$s (${PORT[$s]})"; else aviso "$s (${PORT[$s]}) respondió $estado → journalctl -u entradasya-$s -n 50"; todo_ok=0; fi
done
for url in "/" "/api/events" ; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1$url" || true)
  [[ $c == 200 ]] && ok "nginx $url → $c" || { aviso "nginx $url → $c"; todo_ok=0; }
done
c=$(curl -s -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1/api/tickets/batch" || true)
[[ $c == 404 ]] && ok "nginx bloquea /api/tickets/batch (404)" || { aviso "nginx /api/tickets/batch → $c (debería ser 404)"; todo_ok=0; }

echo
if [[ $todo_ok == 1 ]]; then
  printf '\033[1;32mEntradasYa instalado.\033[0m  Web: %s   Correos: http://localhost:8025\n' "$PUBLIC_URL"
else
  printf '\033[1;33mInstalado con avisos: revisa los servicios marcados arriba.\033[0m\n'
  exit 1   # para que el pipeline salga en rojo
fi
