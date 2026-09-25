#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — Backup OFFSITE (cópia fora do servidor)
#
#  Envia os backups publicados por td-backup.sh para um bucket S3-compatível
#  (AWS S3, Cloudflare R2, Backblaze B2, Wasabi, MinIO…) via rclone, SEMPRE
#  criptografados no cliente (rclone crypt: conteúdo E nomes de arquivo) — o
#  provedor do bucket nunca vê CPF, endereço, nem o nome de uma tabela.
#
#  Uso (chamado pelo td-backup.sh e pelo cron do container `backup`):
#    td-offsite.sh full          → base_* + dump_* (+.sha256) + retention/  → <prefixo>/snapshots
#                                  e confere o dump mais recente no destino (cryptcheck)
#    td-offsite.sh wal           → wal_archive/                             → <prefixo>/wal   (RPO do PITR)
#    td-offsite.sh check         → confere o dump mais recente no destino, sem enviar nada
#    td-offsite.sh restore-test D→ baixa o dump mais recente do bucket para D e valida o sha256
#                                  (ensaio de DR: prova que dá pra VOLTAR, não só que subiu)
#    td-offsite.sh enabled       → exit 0 se o offsite está configurado, 1 se não
#
#  Env obrigatórias para ligar (sem OFFSITE_S3_BUCKET o script sai 0 = desligado):
#    OFFSITE_S3_BUCKET               nome do bucket
#    OFFSITE_S3_ACCESS_KEY_ID        chave com Put/Get/List (sem Delete — ver doc/OPERACAO_BACKUP_OFFSITE.md)
#    OFFSITE_S3_SECRET_ACCESS_KEY
#    OFFSITE_CRYPT_PASSWORD          senha da criptografia no cliente (guardar FORA do servidor!)
#    OFFSITE_CRYPT_SALT              segunda senha (salt) do rclone crypt
#  Opcionais:
#    OFFSITE_S3_ENDPOINT             vazio = AWS; R2: https://<account>.r2.cloudflarestorage.com
#    OFFSITE_S3_PROVIDER             AWS | Cloudflare | Backblaze | Wasabi | Minio | Other (default Other)
#    OFFSITE_S3_REGION               default us-east-1 (R2: auto)
#    OFFSITE_S3_PREFIX               default techdriver
#    OFFSITE_MAX_AGE                 só envia arquivos mais novos que isso (ex.: 72h) — acelera a
#                                    varredura de arquivos de WAL enormes; vazio = tudo que falta
#    OFFSITE_RETRIES                 tentativas do comando inteiro (default 3)
#    OFFSITE_RETRY_SLEEP             segundos entre tentativas, multiplicado pela tentativa (default 60)
#    OFFSITE_BWLIMIT                 limite de banda do rclone (ex.: 20M)
#    OFFSITE_ALLOW_PLAINTEXT=1       desliga a exigência de criptografia (NUNCA em produção)
#    ALERT_WEBHOOK_URL               destino do alerta de falha (mesmo do td-backup.sh)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# Mesmo motivo do td-backup.sh: roda de uma cópia congelada (bash lê o script
# incrementalmente; um deploy trocando o arquivo no meio de um upload longo
# faria o bash continuar no deslocamento errado do conteúdo novo).
if [ -z "${TD_OFFSITE_FROZEN:-}" ]; then
  FROZEN="$(mktemp /tmp/td-offsite.XXXXXX)"
  cp "$0" "$FROZEN"
  TD_OFFSITE_FROZEN="$FROZEN" exec bash "$FROZEN" "$@"
fi
trap 'rm -f "$TD_OFFSITE_FROZEN"' EXIT

MODE="${1:-full}"
BACKUP_DIR="${BACKUP_DIR:-/var/lib/postgresql/backups}"
WAL_ARCHIVE_DIR="${WAL_ARCHIVE_DIR:-/var/lib/postgresql/wal_archive}"
PREFIX="${OFFSITE_S3_PREFIX:-techdriver}"
RETRIES="${OFFSITE_RETRIES:-3}"
RETRY_SLEEP="${OFFSITE_RETRY_SLEEP:-60}"

log() { echo "[$(date -u +%H:%M:%S)] offsite: $*"; }
alert() {
  [ -n "${ALERT_WEBHOOK_URL:-}" ] && \
    curl -sf -X POST "$ALERT_WEBHOOK_URL" -H 'Content-Type: application/json' \
      -d "{\"text\":\"🔴 [TechDriver Backup OFFSITE] $1\"}" >/dev/null 2>&1 || true
}

if [ -z "${OFFSITE_S3_BUCKET:-}" ]; then
  [ "$MODE" = "enabled" ] && exit 1
  log "desligado (OFFSITE_S3_BUCKET vazio) — nada enviado"
  exit 0
fi
[ "$MODE" = "enabled" ] && exit 0

falhar() { log "FALHA: $1"; alert "$1"; exit 1; }

command -v rclone >/dev/null 2>&1 || falhar "rclone não instalado no container de backup (apk add rclone)"
[ -n "${OFFSITE_S3_ACCESS_KEY_ID:-}" ] && [ -n "${OFFSITE_S3_SECRET_ACCESS_KEY:-}" ] \
  || falhar "OFFSITE_S3_ACCESS_KEY_ID/OFFSITE_S3_SECRET_ACCESS_KEY não configurados"

# ── Remotos do rclone definidos 100% por variável de ambiente (sem arquivo de
#    config com segredo em disco). `tds3` = bucket cru; `tdcrypt` = camada de
#    criptografia por cima dele.
export RCLONE_CONFIG_TDS3_TYPE=s3
export RCLONE_CONFIG_TDS3_PROVIDER="${OFFSITE_S3_PROVIDER:-Other}"
export RCLONE_CONFIG_TDS3_ACCESS_KEY_ID="$OFFSITE_S3_ACCESS_KEY_ID"
export RCLONE_CONFIG_TDS3_SECRET_ACCESS_KEY="$OFFSITE_S3_SECRET_ACCESS_KEY"
export RCLONE_CONFIG_TDS3_REGION="${OFFSITE_S3_REGION:-us-east-1}"
export RCLONE_CONFIG_TDS3_ENV_AUTH=false
# Chave sem permissão de criar bucket (least privilege) → não tentar criar.
export RCLONE_CONFIG_TDS3_NO_CHECK_BUCKET=true
[ -n "${OFFSITE_S3_ENDPOINT:-}" ] && export RCLONE_CONFIG_TDS3_ENDPOINT="$OFFSITE_S3_ENDPOINT"

if [ -n "${OFFSITE_CRYPT_PASSWORD:-}" ]; then
  [ -n "${OFFSITE_CRYPT_SALT:-}" ] || falhar "OFFSITE_CRYPT_SALT obrigatório junto com OFFSITE_CRYPT_PASSWORD"
  export RCLONE_CONFIG_TDCRYPT_TYPE=crypt
  export RCLONE_CONFIG_TDCRYPT_REMOTE="tds3:${OFFSITE_S3_BUCKET}/${PREFIX}"
  export RCLONE_CONFIG_TDCRYPT_FILENAME_ENCRYPTION=standard
  export RCLONE_CONFIG_TDCRYPT_DIRECTORY_NAME_ENCRYPTION=true
  RCLONE_CONFIG_TDCRYPT_PASSWORD="$(rclone obscure "$OFFSITE_CRYPT_PASSWORD")"
  RCLONE_CONFIG_TDCRYPT_PASSWORD2="$(rclone obscure "$OFFSITE_CRYPT_SALT")"
  export RCLONE_CONFIG_TDCRYPT_PASSWORD RCLONE_CONFIG_TDCRYPT_PASSWORD2
  DEST="tdcrypt:"
  CHECK_CMD=(rclone cryptcheck)
elif [ "${OFFSITE_ALLOW_PLAINTEXT:-}" = "1" ]; then
  log "⚠️  SEM criptografia no cliente (OFFSITE_ALLOW_PLAINTEXT=1) — backups contêm dados pessoais (LGPD)"
  DEST="tds3:${OFFSITE_S3_BUCKET}/${PREFIX}/"
  CHECK_CMD=(rclone check --one-way)
else
  falhar "OFFSITE_CRYPT_PASSWORD não configurada — backup com dados pessoais não sai do servidor sem criptografia"
fi

RCLONE_OPTS=(--retries 3 --low-level-retries 10 --stats-one-line --stats 60s -v)
[ -n "${OFFSITE_BWLIMIT:-}" ] && RCLONE_OPTS+=(--bwlimit "$OFFSITE_BWLIMIT")
[ -n "${OFFSITE_MAX_AGE:-}" ] && AGE_OPTS=(--max-age "$OFFSITE_MAX_AGE") || AGE_OPTS=()

# Retry do comando inteiro (além dos retries internos do rclone): cobre queda
# de rede/DNS/endpoint por minutos, não só erro pontual de um objeto.
tentar() {
  local desc="$1"; shift
  local n=1
  while true; do
    if "$@"; then return 0; fi
    if [ "$n" -ge "$RETRIES" ]; then
      return 1
    fi
    log "$desc falhou (tentativa $n/$RETRIES) — nova tentativa em $((RETRY_SLEEP * n))s"
    sleep $((RETRY_SLEEP * n))
    n=$((n + 1))
  done
}

latest_dump() {
  for f in $(ls -1t "$BACKUP_DIR"/dump_*.dump 2>/dev/null); do
    [ -f "$f.sha256" ] && { basename "$f"; return 0; }
  done
  return 1
}

verificar_destino() {
  local d; d="$(latest_dump)" || falhar "nenhum dump publicado localmente para conferir no destino"
  # cryptcheck/check comparam o conteúdo local com o objeto remoto (hash do
  # dado cifrado), não só "o nome existe".
  tentar "conferência de $d no destino" \
    "${CHECK_CMD[@]}" "$BACKUP_DIR" "${DEST}snapshots" --include "/$d" --include "/$d.sha256" "${RCLONE_OPTS[@]}" \
    || falhar "dump $d NÃO confere no destino após upload"
  log "conferido no destino: $d (+ .sha256)"
}

case "$MODE" in
  full)
    INICIO=$(date +%s)
    log "snapshots → ${DEST}snapshots (bucket ${OFFSITE_S3_BUCKET}, prefixo ${PREFIX})"
    # Só o que td-backup.sh PUBLICOU: base_*/, dump_* com .sha256 e o arquivo
    # de retenção. inprogress_* (execução interrompida) nunca sai daqui.
    tentar "upload dos snapshots" rclone copy "$BACKUP_DIR" "${DEST}snapshots" \
      --include '/base_*/**' --include '/dump_*.dump' --include '/dump_*.dump.sha256' --include '/retention/**' \
      "${AGE_OPTS[@]}" "${RCLONE_OPTS[@]}" \
      || falhar "upload dos snapshots falhou após $RETRIES tentativas"
    verificar_destino
    date +%s > "$BACKUP_DIR/.last_offsite_ok"
    log "OK — snapshots enviados e conferidos em $(( $(date +%s) - INICIO ))s"
    ;;

  wal)
    INICIO=$(date +%s)
    tentar "upload do WAL" rclone copy "$WAL_ARCHIVE_DIR" "${DEST}wal" \
      --include '/[0-9A-F]*' "${AGE_OPTS[@]}" "${RCLONE_OPTS[@]}" \
      || falhar "upload do WAL falhou após $RETRIES tentativas — PITR offsite parado"
    date +%s > "$BACKUP_DIR/.last_offsite_wal_ok"
    log "OK — WAL enviado em $(( $(date +%s) - INICIO ))s"
    ;;

  check)
    verificar_destino
    ;;

  restore-test)
    ALVO="${2:?uso: td-offsite.sh restore-test <diretório-vazio>}"
    mkdir -p "$ALVO"
    D="$(rclone lsf "${DEST}snapshots" --include '/dump_*.dump' "${RCLONE_OPTS[@]}" | sort | tail -1)"
    [ -n "$D" ] || falhar "restore-test: nenhum dump no destino"
    tentar "download de $D" rclone copy "${DEST}snapshots" "$ALVO" --include "/$D" --include "/$D.sha256" "${RCLONE_OPTS[@]}" \
      || falhar "restore-test: download de $D falhou"
    (cd "$ALVO" && sha256sum -c "$D.sha256" >/dev/null 2>&1) \
      || (cd "$ALVO" && sed "s#  .*/#  #" "$D.sha256" | sha256sum -c - >/dev/null) \
      || falhar "restore-test: sha256 de $D NÃO confere após download"
    log "restore-test OK — $D baixado do bucket e sha256 confere"
    ;;

  *) echo "uso: td-offsite.sh {full|wal|check|restore-test <dir>|enabled}"; exit 2 ;;
esac
