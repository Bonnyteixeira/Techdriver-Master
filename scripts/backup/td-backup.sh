#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — Backup automatizado (F-01)
#
#  Uso (via cron no host, ou como serviço `backup` no docker-compose):
#    td-backup.sh full         → base backup + dump lógico (diário)
#    td-backup.sh incremental  → força troca de WAL + verifica arquivo (horário)
#    td-backup.sh verify       → restaura o último backup num DB descartável e
#                                confere contagens + integridade (semanal / CI)
#    td-backup.sh status       → falha (e alerta) se o último full/dump publicado
#                                tiver > MAX_FULL_AGE_HOURS (26) ou o último WAL
#                                > MAX_WAL_AGE_MINUTES (15) (horário / pós-deploy)
#
#  Env:
#    PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE
#    BACKUP_DIR         (default /var/lib/postgresql/backups)
#    WAL_ARCHIVE_DIR    (default /var/lib/postgresql/wal_archive)
#    RETAIN_FULL_DAYS   (default 30)  — full backups
#    RETAIN_WAL_DAYS    (default 35)  — segmentos de WAL (RETAIN_FULL + folga)
#    OFFSITE_S3_*       (opcional) — cópia criptografada fora do servidor, ver
#                       td-offsite.sh e doc/OPERACAO_BACKUP_OFFSITE.md
#    OFFSITE_CMD        (legado, opcional) — comando livre; se definido, substitui td-offsite.sh
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# Bash lê o script aos poucos enquanto executa: se o arquivo for trocado no
# meio de um full de minutos (git reset --hard do deploy coincidindo com o
# cron das 03:00, ou edição do bind mount), ele continua do deslocamento de
# bytes antigo no conteúdo novo. Achado real em 2026-09-24, ao editar este
# arquivo durante um full. Por isso roda sempre de uma cópia congelada.
if [ -z "${TD_BACKUP_FROZEN:-}" ]; then
  FROZEN="$(mktemp /tmp/td-backup.XXXXXX)"
  cp "$0" "$FROZEN"
  TD_BACKUP_SRC_DIR="$(cd "$(dirname "$0")" && pwd)" TD_BACKUP_FROZEN="$FROZEN" exec bash "$FROZEN" "$@"
fi
trap 'rm -f "$TD_BACKUP_FROZEN"' EXIT

MODE="${1:-full}"
SCRIPTS_DIR="${TD_BACKUP_SRC_DIR:-/scripts}"
BACKUP_DIR="${BACKUP_DIR:-/var/lib/postgresql/backups}"
WAL_ARCHIVE_DIR="${WAL_ARCHIVE_DIR:-/var/lib/postgresql/wal_archive}"
RETAIN_FULL_DAYS="${RETAIN_FULL_DAYS:-30}"
RETAIN_WAL_DAYS="${RETAIN_WAL_DAYS:-35}"
PGDATABASE="${PGDATABASE:-techdriver_db}"
TS="$(date -u +%Y%m%dT%H%M%SZ)"

log() { echo "[$(date -u +%H:%M:%S)] $*"; }
alert() {
  [ -n "${ALERT_WEBHOOK_URL:-}" ] && \
    curl -sf -X POST "$ALERT_WEBHOOK_URL" -H 'Content-Type: application/json' \
      -d "{\"text\":\"🔴 [TechDriver Backup] $1\"}" >/dev/null 2>&1 || true
}
trap 'alert "FALHA no backup ($MODE) — ver logs"; exit 1' ERR

mkdir -p "$BACKUP_DIR"

# Métricas para o Prometheus (job "backup", servidas pelo httpd do container
# em :9111/metrics.txt). Derivadas dos ARQUIVOS publicados, não de "rodou ok":
# se o container morre, o alvo some (up==0 → BackupAgentDown); se o full
# falha dias seguidos, o timestamp envelhece (BackupFullStale). Ver
# docker/observability/alert-rules.yml, grupo techdriver-backup.
METRICS_DIR="${METRICS_DIR:-/var/lib/td-metrics}"
write_metrics() {
  mkdir -p "$METRICS_DIR" 2>/dev/null || return 0
  local b d w ts_b=0 ts_d=0 ts_w=0 avail=0 size=0 last_ok=0
  b=$(ls -1td "$BACKUP_DIR"/base_* 2>/dev/null | head -1 || true)
  d=$(for f in $(ls -1t "$BACKUP_DIR"/dump_*.dump 2>/dev/null); do [ -f "$f.sha256" ] && { echo "$f"; break; }; done)
  w=$(ls -1t "$WAL_ARCHIVE_DIR" 2>/dev/null | grep -E '^[0-9A-F]{24}$' | head -1 || true)
  [ -n "$b" ] && ts_b=$(stat -c %Y "$b")
  [ -n "$d" ] && ts_d=$(stat -c %Y "$d")
  [ -n "$w" ] && ts_w=$(stat -c %Y "$WAL_ARCHIVE_DIR/$w")
  [ -f "$BACKUP_DIR/.last_full_ok" ] && last_ok=$(cat "$BACKUP_DIR/.last_full_ok")
  local off_en=0 off_ok=0 off_wal=0
  [ -n "${OFFSITE_S3_BUCKET:-}" ] && off_en=1
  [ -f "$BACKUP_DIR/.last_offsite_ok" ] && off_ok=$(cat "$BACKUP_DIR/.last_offsite_ok")
  [ -f "$BACKUP_DIR/.last_offsite_wal_ok" ] && off_wal=$(cat "$BACKUP_DIR/.last_offsite_wal_ok")
  read -r size avail <<<"$(df -Pk "$BACKUP_DIR" | awk 'NR==2{print $2*1024, $4*1024}')"
  cat > "$METRICS_DIR/metrics.txt.tmp" <<EOM
# HELP td_backup_newest_base_timestamp_seconds mtime do base_* publicado mais recente (fim do pg_basebackup).
# TYPE td_backup_newest_base_timestamp_seconds gauge
td_backup_newest_base_timestamp_seconds $ts_b
# HELP td_backup_newest_dump_timestamp_seconds mtime do dump_*.dump publicado (com .sha256) mais recente.
# TYPE td_backup_newest_dump_timestamp_seconds gauge
td_backup_newest_dump_timestamp_seconds $ts_d
# HELP td_backup_newest_wal_timestamp_seconds mtime do segmento de WAL arquivado mais recente.
# TYPE td_backup_newest_wal_timestamp_seconds gauge
td_backup_newest_wal_timestamp_seconds $ts_w
# HELP td_backup_last_full_success_timestamp_seconds fim do último td-backup.sh full bem-sucedido.
# TYPE td_backup_last_full_success_timestamp_seconds gauge
td_backup_last_full_success_timestamp_seconds $last_ok
# HELP td_backup_fs_avail_bytes espaço livre no volume de backups.
# TYPE td_backup_fs_avail_bytes gauge
td_backup_fs_avail_bytes $avail
# HELP td_backup_fs_size_bytes tamanho do volume de backups.
# TYPE td_backup_fs_size_bytes gauge
td_backup_fs_size_bytes $size
# HELP td_backup_offsite_enabled 1 se a cópia offsite (td-offsite.sh) está configurada.
# TYPE td_backup_offsite_enabled gauge
td_backup_offsite_enabled $off_en
# HELP td_backup_last_offsite_success_timestamp_seconds fim do último envio+conferência de snapshots ao bucket.
# TYPE td_backup_last_offsite_success_timestamp_seconds gauge
td_backup_last_offsite_success_timestamp_seconds $off_ok
# HELP td_backup_last_offsite_wal_success_timestamp_seconds fim do último envio de WAL ao bucket.
# TYPE td_backup_last_offsite_wal_success_timestamp_seconds gauge
td_backup_last_offsite_wal_success_timestamp_seconds $off_wal
# HELP td_backup_metrics_generated_timestamp_seconds quando estas métricas foram geradas.
# TYPE td_backup_metrics_generated_timestamp_seconds gauge
td_backup_metrics_generated_timestamp_seconds $(date +%s)
EOM
  mv "$METRICS_DIR/metrics.txt.tmp" "$METRICS_DIR/metrics.txt"
}

case "$MODE" in
  full)
    log "full backup → $BACKUP_DIR/base_$TS"
    # Escrita atômica: tudo nasce com prefixo inprogress_ e só ganha o nome
    # final (base_*/dump_*) depois de completo. Achado real (2026-09-23): um
    # full interrompido no meio do pg_dump deixou um dump_*.dump truncado
    # (625 KB, sem .sha256) com nome de snapshot válido — o `verify` e o
    # td-pitr-restore.sh (que pegam "o mais recente" por glob) o escolheriam.
    find "$BACKUP_DIR" -maxdepth 1 -name 'inprogress_*' -mmin +360 -exec rm -rf {} +
    TMP_BASE="$BACKUP_DIR/inprogress_base_$TS"
    TMP_DUMP="$BACKUP_DIR/inprogress_dump_${TS}.dump"

    # 1. base backup físico (para PITR)
    pg_basebackup -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" \
      -D "$TMP_BASE" -Ft -z -Xs -P -c fast
    echo "$TS" > "$TMP_BASE/BACKUP_LABEL_TS"

    # 2. dump lógico (restauração seletiva / portabilidade / verificação rápida)
    pg_dump -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d "$PGDATABASE" \
      -Fc -f "$TMP_DUMP"

    # 3. checksum de integridade + publicação atômica (rename no mesmo volume)
    mv "$TMP_DUMP" "$BACKUP_DIR/dump_${TS}.dump"
    sha256sum "$BACKUP_DIR/dump_${TS}.dump" > "$BACKUP_DIR/dump_${TS}.dump.sha256"
    mv "$TMP_BASE" "$BACKUP_DIR/base_$TS"
    SIZE=$(du -sh "$BACKUP_DIR/base_$TS" | cut -f1)

    # 4. retenção
    find "$BACKUP_DIR" -maxdepth 1 -name 'base_*'  -type d -mtime "+$RETAIN_FULL_DAYS" -exec rm -rf {} +
    find "$BACKUP_DIR" -maxdepth 1 -name 'dump_*'  -type f -mtime "+$RETAIN_FULL_DAYS" -delete
    find "$WAL_ARCHIVE_DIR" -type f -mtime "+$RETAIN_WAL_DAYS" -delete 2>/dev/null || true

    date +%s > "$BACKUP_DIR/.last_full_ok"

    # 5. offsite — cópia criptografada fora do servidor (td-offsite.sh: rclone
    #    + crypt, retry, conferência pós-upload, alerta próprio). Falha do
    #    offsite NÃO desfaz o full local já publicado: tem métrica/alerta
    #    próprios (BackupOffsiteStale) em vez de marcar o full como falho.
    if [ -n "${OFFSITE_CMD:-}" ]; then
      log "offsite (OFFSITE_CMD legado): $OFFSITE_CMD"
      eval "$OFFSITE_CMD" || alert "OFFSITE_CMD falhou — cópia fora do servidor NÃO foi feita"
    else
      "$SCRIPTS_DIR/td-offsite.sh" full || log "offsite falhou (alerta já enviado por td-offsite.sh)"
    fi
    write_metrics
    log "full backup OK — base $SIZE + dump $(du -sh "$BACKUP_DIR/dump_${TS}.dump" | cut -f1)"
    ;;

  incremental)
    # PITR é contínuo via archive_command; aqui só forçamos o fechamento do
    # segmento corrente e confirmamos que ele chegou ao arquivo.
    BEFORE=$(psql -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d "$PGDATABASE" -tAc "SELECT pg_walfile_name(pg_current_wal_lsn())")
    psql -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d "$PGDATABASE" -tAc "SELECT pg_switch_wal()" >/dev/null
    sleep 3
    if [ -f "$WAL_ARCHIVE_DIR/$BEFORE" ]; then
      log "incremental OK — WAL $BEFORE arquivado"
    else
      alert "WAL $BEFORE NÃO chegou ao arquivo em 3s — verificar archive_command"
      exit 1
    fi
    ;;

  verify)
    # só dumps publicados (com .sha256) — nunca um resto de execução interrompida
    LATEST=$(for f in $(ls -1t "$BACKUP_DIR"/dump_*.dump 2>/dev/null); do
               [ -f "$f.sha256" ] && { echo "$f"; break; }; done)
    [ -z "$LATEST" ] && { echo "nenhum dump para verificar"; exit 1; }
    log "verify → $LATEST"
    sha256sum -c "${LATEST}.sha256"
    psql -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d postgres -c "DROP DATABASE IF EXISTS td_verify" >/dev/null
    psql -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d postgres -c "CREATE DATABASE td_verify" >/dev/null
    pg_restore -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d td_verify --no-owner --no-acl "$LATEST"
    SRC=$(psql -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d "$PGDATABASE" -tAc "SELECT count(*) FROM audit_logs")
    RST=$(psql -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d td_verify     -tAc "SELECT count(*) FROM audit_logs")
    psql -h "${PGHOST:-postgres}" -U "${PGUSER:-techdriver}" -d postgres -c "DROP DATABASE td_verify" >/dev/null
    [ "$SRC" = "$RST" ] || { alert "verify FALHOU: audit_logs src=$SRC rst=$RST"; exit 1; }
    log "verify OK — audit_logs src=$SRC == rst=$RST"
    ;;

  status)
    # Causa C1 (2026-09-24): o container de backup ficou ~5,5 dias fora da
    # stack (recriada com outro conjunto de compose) e nada acusou, porque o
    # WALArchiveStalled só olha o arquivamento (feito pelo próprio Postgres,
    # que seguiu normal). Este modo mede a idade do que foi PUBLICADO: roda de
    # hora em hora no cron (alerta se um full falhar dias seguidos) e no fim
    # do deploy-production.yml (falha o deploy se o backup não estiver de pé).
    MAX_FULL_AGE_H="${MAX_FULL_AGE_HOURS:-26}"
    MAX_WAL_AGE_MIN="${MAX_WAL_AGE_MINUTES:-15}"
    NOW=$(date +%s); PROBLEMS=""
    BASE=$(ls -1td "$BACKUP_DIR"/base_* 2>/dev/null | head -1 || true)
    DUMP=$(for f in $(ls -1t "$BACKUP_DIR"/dump_*.dump 2>/dev/null); do
             [ -f "$f.sha256" ] && { echo "$f"; break; }; done)
    WAL=$(ls -1t "$WAL_ARCHIVE_DIR" 2>/dev/null | grep -E '^[0-9A-F]{24}$' | head -1 || true)
    age_h() { echo $(( (NOW - $(stat -c %Y "$1")) / 3600 )); }
    if [ -z "$BASE" ]; then PROBLEMS="$PROBLEMS; nenhum base backup publicado"
    elif [ "$(age_h "$BASE")" -ge "$MAX_FULL_AGE_H" ]; then PROBLEMS="$PROBLEMS; último base tem $(age_h "$BASE")h (limite ${MAX_FULL_AGE_H}h)"; fi
    if [ -z "$DUMP" ]; then PROBLEMS="$PROBLEMS; nenhum dump publicado (com .sha256)"
    elif [ "$(age_h "$DUMP")" -ge "$MAX_FULL_AGE_H" ]; then PROBLEMS="$PROBLEMS; último dump tem $(age_h "$DUMP")h (limite ${MAX_FULL_AGE_H}h)"; fi
    if [ -z "$WAL" ]; then PROBLEMS="$PROBLEMS; nenhum segmento de WAL arquivado"
    else
      WAL_AGE_MIN=$(( (NOW - $(stat -c %Y "$WAL_ARCHIVE_DIR/$WAL")) / 60 ))
      [ "$WAL_AGE_MIN" -ge "$MAX_WAL_AGE_MIN" ] && PROBLEMS="$PROBLEMS; último WAL arquivado há ${WAL_AGE_MIN}min (limite ${MAX_WAL_AGE_MIN}min)"
    fi
    # Offsite configurado → a cópia fora do servidor também precisa estar em dia.
    if [ -n "${OFFSITE_S3_BUCKET:-}" ]; then
      MAX_OFF_WAL_MIN="${MAX_OFFSITE_WAL_AGE_MINUTES:-120}"
      if [ ! -f "$BACKUP_DIR/.last_offsite_ok" ]; then PROBLEMS="$PROBLEMS; offsite configurado mas nenhum envio de snapshot concluído"
      else
        OFF_H=$(( (NOW - $(cat "$BACKUP_DIR/.last_offsite_ok")) / 3600 ))
        [ "$OFF_H" -ge "$MAX_FULL_AGE_H" ] && PROBLEMS="$PROBLEMS; último envio offsite de snapshot há ${OFF_H}h (limite ${MAX_FULL_AGE_H}h)"
      fi
      if [ -f "$BACKUP_DIR/.last_offsite_wal_ok" ]; then
        OFF_WAL_MIN=$(( (NOW - $(cat "$BACKUP_DIR/.last_offsite_wal_ok")) / 60 ))
        [ "$OFF_WAL_MIN" -ge "$MAX_OFF_WAL_MIN" ] && PROBLEMS="$PROBLEMS; último envio offsite de WAL há ${OFF_WAL_MIN}min (limite ${MAX_OFF_WAL_MIN}min)"
      else PROBLEMS="$PROBLEMS; offsite configurado mas nenhum envio de WAL concluído"; fi
    fi
    write_metrics
    log "status — base=$(basename "${BASE:-nenhum}") dump=$(basename "${DUMP:-nenhum}") wal=${WAL:-nenhum}"
    if [ -n "$PROBLEMS" ]; then
      trap - ERR
      alert "backup DESATUALIZADO:${PROBLEMS#;}"
      echo "status FALHOU:${PROBLEMS#;}"
      exit 1
    fi
    log "status OK — full < ${MAX_FULL_AGE_H}h, WAL < ${MAX_WAL_AGE_MIN}min"
    ;;

  metrics)
    write_metrics
    ;;

  *) echo "uso: td-backup.sh {full|incremental|verify|status|metrics}"; exit 2 ;;
esac
