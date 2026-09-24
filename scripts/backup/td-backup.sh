#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — Backup automatizado (F-01)
#
#  Uso (via cron no host, ou como serviço `backup` no docker-compose):
#    td-backup.sh full         → base backup + dump lógico (diário)
#    td-backup.sh incremental  → força troca de WAL + verifica arquivo (horário)
#    td-backup.sh verify       → restaura o último backup num DB descartável e
#                                confere contagens + integridade (semanal / CI)
#
#  Env:
#    PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE
#    BACKUP_DIR         (default /var/lib/postgresql/backups)
#    WAL_ARCHIVE_DIR    (default /var/lib/postgresql/wal_archive)
#    RETAIN_FULL_DAYS   (default 30)  — full backups
#    RETAIN_WAL_DAYS    (default 35)  — segmentos de WAL (RETAIN_FULL + folga)
#    OFFSITE_CMD        (opcional) — ex.: 'aws s3 sync $BACKUP_DIR s3://td-backups/'
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

MODE="${1:-full}"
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

    # 5. offsite (S3/R2 com versionamento + object-lock em produção)
    [ -n "${OFFSITE_CMD:-}" ] && { log "offsite: $OFFSITE_CMD"; eval "$OFFSITE_CMD"; }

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

  *) echo "uso: td-backup.sh {full|incremental|verify}"; exit 2 ;;
esac
