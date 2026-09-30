# shellcheck shell=bash
# Funções comuns dos scripts de go-live — carregado por source, nunca executado.
set -euo pipefail

GOLIVE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$GOLIVE_DIR/../.." && pwd)"
CONF="${GOLIVE_CONF:-$GOLIVE_DIR/golive.conf}"

passo() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()    { printf '\033[1;32m✔ %s\033[0m\n' "$*"; }
morrer(){ printf '\033[1;31m✖ %s\033[0m\n' "$*" >&2; exit 1; }

carregar_conf() {
  [ -f "$CONF" ] || morrer "$CONF não existe — cp scripts/golive/golive.conf.example scripts/golive/golive.conf e preencha"
  # shellcheck disable=SC1090
  source <(tr -d '\r' < "$CONF")   # tolera golive.conf salvo com CRLF (Bloco de Notas)
  local faltando=()
  for k in "$@"; do
    local val="${!k:-}"
    if [ -z "$val" ] || [[ "$val" == *SUBSTITUIR_POR* ]]; then faltando+=("$k"); fi
  done
  [ ${#faltando[@]} -eq 0 ] || morrer "golive.conf: preencha ${faltando[*]}"
  CHAVE_DEPLOY="${CHAVE_DEPLOY:-}"; CHAVE_DEPLOY="${CHAVE_DEPLOY/#\~/$HOME}"
  SECRETS_FILE="${SECRETS_FILE:-}"; SECRETS_FILE="${SECRETS_FILE/#\~/$HOME}"
  PORTA_SSH="${PORTA_SSH:-22}"
  APP_DIR="${APP_DIR:-/opt/techdriver}"
}

# ssh como `deploy` (depois do provisionamento root não entra mais)
ssh_deploy() { ssh -i "$CHAVE_DEPLOY" -p "$PORTA_SSH" -o StrictHostKeyChecking=accept-new "deploy@$VPS_IP" "$@"; }

COMPOSE_REMOTO="docker compose -f docker-compose.yml -f docker-compose.gate6.yml"
