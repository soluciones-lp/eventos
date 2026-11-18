#!/usr/bin/env bash
# Instala un runner de GitHub Actions (self-hosted) en Ubuntu (servidor o WSL) para los pipelines
# de .github/workflows. El runner corre como el usuario "github-runner", y la única acción que
# puede hacer como root es ejecutar infra/ubuntu/instalar.sh (regla en /etc/sudoers.d).
#
# Uso (como root):
#   sudo bash instalar-runner.sh https://github.com/<usuario>/<repositorio>
# El script pide el token de registro (no se muestra al escribir). Se obtiene en GitHub:
#   Settings → Actions → Runners → New self-hosted runner → línea "./config.sh ... --token XXXX".
# El token vence en 1 hora y sirve una sola vez.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

REPO_URL="${1:-}"
RUNNER_USER=github-runner
RUNNER_DIR=/opt/actions-runner
RUNNER_NAME="${RUNNER_NAME:-$(hostname)-entradasya}"
LABELS=entradasya

paso() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
ok()   { printf '    \033[32m✔\033[0m %s\n' "$*"; }
falla(){ printf '\033[31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || falla "ejecuta este script como root: sudo bash $0 <url-del-repositorio>"
[[ "$REPO_URL" =~ ^https://github\.com/[^/]+/[^/]+$ ]] || falla "pasa la URL del repositorio, por ejemplo: https://github.com/usuario/repositorio"
REPO_NAME="${REPO_URL##*/}"
WORK="$RUNNER_DIR/_work/$REPO_NAME/$REPO_NAME"   # donde el runner descarga el repositorio

# ---------------------------------------------------------------------------
paso "1/5 Usuario $RUNNER_USER"
id "$RUNNER_USER" &>/dev/null || useradd --system --create-home --home-dir "$RUNNER_DIR" --shell /bin/bash "$RUNNER_USER"
install -d -o "$RUNNER_USER" -g "$RUNNER_USER" "$RUNNER_DIR"
ok "usuario $RUNNER_USER, carpeta $RUNNER_DIR"

# ---------------------------------------------------------------------------
paso "2/5 Descargar el runner de GitHub Actions"
if [[ ! -x "$RUNNER_DIR/config.sh" ]]; then
  version=$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest | grep -oP '"tag_name":\s*"v\K[^"]+')
  [[ -n "$version" ]] || falla "no se pudo consultar la última versión del runner"
  curl -fsSL "https://github.com/actions/runner/releases/download/v$version/actions-runner-linux-x64-$version.tar.gz" \
    | runuser -u "$RUNNER_USER" -- tar -xz -C "$RUNNER_DIR"
  ok "runner $version descargado"
else
  ok "ya estaba descargado (el runner se actualiza solo)"
fi
(cd "$RUNNER_DIR" && ./bin/installdependencies.sh >/dev/null)
ok "dependencias del runner instaladas"

# ---------------------------------------------------------------------------
paso "3/5 Registrar el runner en $REPO_URL"
# Las versiones nuevas del runner renombran .runner a .runner_migrated: se revisan los dos.
if [[ -f "$RUNNER_DIR/.runner" || -f "$RUNNER_DIR/.runner_migrated" ]]; then
  ok "ya estaba registrado (para registrarlo en otro repositorio: cd $RUNNER_DIR && sudo ./svc.sh uninstall && sudo rm -f .runner* .credentials* .service)"
else
  read -rsp "    Pega el token de registro y presiona Enter (no se verá): " TOKEN; echo
  [[ -n "$TOKEN" ]] || falla "token vacío"
  runuser -u "$RUNNER_USER" -- bash -c "cd '$RUNNER_DIR' && ./config.sh --unattended --replace \
    --url '$REPO_URL' --token '$TOKEN' --name '$RUNNER_NAME' --labels '$LABELS' --work _work"
  unset TOKEN
  ok "registrado como '$RUNNER_NAME' con la etiqueta '$LABELS'"
fi

# ---------------------------------------------------------------------------
paso "4/5 Permiso para desplegar (y nada más)"
# El runner solo puede ejecutar como root el instalador del repositorio descargado.
cat > /etc/sudoers.d/entradasya-deploy <<EOF
# Generado por instalar-runner.sh: el runner de GitHub Actions solo puede ejecutar el instalador.
$RUNNER_USER ALL=(root) NOPASSWD: /usr/bin/bash $WORK/infra/ubuntu/instalar.sh *
EOF
chmod 440 /etc/sudoers.d/entradasya-deploy
visudo -cf /etc/sudoers.d/entradasya-deploy >/dev/null || { rm -f /etc/sudoers.d/entradasya-deploy; falla "regla de sudoers inválida"; }
ok "sudo permitido solo para: /usr/bin/bash $WORK/infra/ubuntu/instalar.sh"

# ---------------------------------------------------------------------------
paso "5/5 Servicio de systemd (arranca solo con el sistema)"
cd "$RUNNER_DIR"
[[ -f .service ]] || ./svc.sh install "$RUNNER_USER" >/dev/null   # svc.sh deja el nombre de la unidad en .service
./svc.sh start >/dev/null 2>&1 || true
sleep 2
./svc.sh status | grep -E "Active:" | sed 's/^ */    /'

echo
printf '\033[1;32mRunner listo.\033[0m En GitHub: Settings → Actions → Runners debe aparecer "%s" como Idle.\n' "$RUNNER_NAME"
