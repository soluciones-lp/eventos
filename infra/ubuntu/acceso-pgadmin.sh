#!/usr/bin/env bash
# Permite administrar las bases de EntradasYa desde pgAdmin en Windows cuando PostgreSQL corre
# en Ubuntu (WSL). Solo para desarrollo o demostraciones: crea un SUPERUSUARIO (puede crear,
# modificar y borrar todo) que solo se conecta desde la red interna de WSL. No lo uses en el
# servidor real.
#
# Uso (como root):  sudo bash acceso-pgadmin.sh
# Pide la contraseña del usuario "admin" (no se muestra al escribir).
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

ROL="${ROL:-admin}"

ok()   { printf '    \033[32m✔\033[0m %s\n' "$*"; }
falla(){ printf '\033[31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || falla "ejecuta este script como root: sudo bash $0"

VER=$(ls /etc/postgresql | sort -V | tail -1)
CONF="/etc/postgresql/$VER/main"
[[ -d "$CONF" ]] || falla "no encuentro la configuración de PostgreSQL en $CONF"

# Red interna de WSL (por ejemplo 172.20.160.0/20): solo desde ahí se aceptan conexiones.
CIDR=$(ip -o -f inet addr show eth0 | awk '{print $4}' | head -1)
RED=$(python3 -c 'import ipaddress,sys; print(ipaddress.ip_interface(sys.argv[1]).network)' "$CIDR")
IP=${CIDR%/*}

# 1. Superusuario para administrar desde pgAdmin
read -rsp "Elige una contraseña para el usuario '$ROL' (no se verá): " CLAVE; echo
[[ ${#CLAVE} -ge 12 ]] || falla "la contraseña de un superusuario debe tener al menos 12 caracteres"
existe=$(runuser -u postgres -- psql -qAt -c "SELECT 1 FROM pg_roles WHERE rolname='$ROL'")
accion=$([[ -n "$existe" ]] && echo ALTER || echo CREATE)
runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q -v clave="$CLAVE" <<SQL
$accion ROLE $ROL LOGIN SUPERUSER PASSWORD :'clave';
SQL
unset CLAVE
ok "usuario '$ROL': SUPERUSUARIO, puede crear, modificar y borrar en todas las bases"

# 2. Escuchar también fuera de localhost (la regla del paso 3 decide quién entra)
echo "listen_addresses = '*'   # agregado por acceso-pgadmin.sh" > "$CONF/conf.d/entradasya-pgadmin.conf"
ok "PostgreSQL escucha en todas las interfaces de Ubuntu"

# 3. Solo este usuario, solo desde la red de WSL, con contraseña cifrada
REGLA="host all $ROL $RED scram-sha-256   # acceso-pgadmin.sh"
sed -i "/# acceso-pgadmin.sh$/d" "$CONF/pg_hba.conf"
echo "$REGLA" >> "$CONF/pg_hba.conf"
ok "pg_hba.conf: entra solo '$ROL' desde $RED"

systemctl restart postgresql
sleep 2
ok "PostgreSQL reiniciado ($(systemctl is-active postgresql))"

cat <<EOF

En pgAdmin (Windows): clic derecho en Servers → Register → Server…
  General    → Name:     EntradasYa (Ubuntu)
  Connection → Host:     $IP
               Port:     5432
               Username: $ROL
               Password: la que acabas de elegir

Si reinicias la PC, la IP de Ubuntu puede cambiar: vuelve a ejecutar este script.
EOF
