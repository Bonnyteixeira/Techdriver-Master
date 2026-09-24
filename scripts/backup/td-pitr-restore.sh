#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — Point-in-Time Recovery (F-02)
#
#  Restaura o cluster para um instante arbitrário a partir do último base
#  backup físico + replay do WAL arquivado até o target.
#
#  Uso:
#    td-pitr-restore.sh '2026-09-02 14:03:00-03'   /var/lib/postgresql/pitr_data
#    td-pitr-restore.sh latest                     /var/lib/postgresql/pitr_data
#
#  Sobe um PostgreSQL efêmero apontando para o diretório restaurado — NÃO toca
#  o cluster de produção. Serve para: recuperar dados apagados por engano,
#  auditoria forense ("como estava a DRE às 14h?"), e o teste de DR.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

TARGET_TIME="${1:?informe o target: 'YYYY-MM-DD HH:MM:SS-TZ' ou 'latest'}"
RESTORE_DIR="${2:?informe o diretório de restauração}"
BACKUP_DIR="${BACKUP_DIR:-/var/lib/postgresql/backups}"
WAL_ARCHIVE_DIR="${WAL_ARCHIVE_DIR:-/var/lib/postgresql/wal_archive}"

# Achado real (2026-09-24): antes pegava SEMPRE o base mais recente. Para um
# alvo anterior a ele (o caso de uso "recuperar o que foi apagado às 14h"), o
# Postgres abortava com "FATAL: requested recovery stop point is before
# consistent recovery point". Agora: o base mais novo cujo pg_basebackup
# TERMINOU antes do alvo (mtime do diretório = escrita do BACKUP_LABEL_TS,
# logo após o fim do base — o ponto de consistência). Não consulta o banco:
# num DR o primário pode estar fora do ar.
to_epoch() {  # 'YYYY-MM-DD HH:MM:SS[.frac](Z|±HH[:MM])' → epoch UTC
  local re='^([0-9]{4}-[0-9]{2}-[0-9]{2})[ T]([0-9]{2}:[0-9]{2}:[0-9]{2})(\.[0-9]+)?[ ]?(Z|[+-][0-9]{2}(:?[0-9]{2})?)$'
  [[ "$1" =~ $re ]] || { echo "alvo '$1' inválido — use 'YYYY-MM-DD HH:MM:SS-03' (fuso obrigatório) ou 'latest'" >&2; return 1; }
  local base tz="${BASH_REMATCH[4]}" off=0
  base=$(date -u -d "${BASH_REMATCH[1]} ${BASH_REMATCH[2]}" +%s) || return 1
  if [ "$tz" != "Z" ]; then
    local sign="${tz:0:1}" hh="${tz:1:2}" mm="${tz: -2}"
    [ ${#tz} -eq 3 ] && mm=00
    off=$(( 10#$hh * 3600 + 10#$mm * 60 ))
    [ "$sign" = "-" ] && off=$(( -off ))
  fi
  echo $(( base - off ))
}

if [ "$TARGET_TIME" = "latest" ]; then
  BASE=$(ls -1td "$BACKUP_DIR"/base_* 2>/dev/null | head -1)
else
  TARGET_EPOCH=$(to_epoch "$TARGET_TIME") || exit 2
  BASE=""
  for d in $(ls -1td "$BACKUP_DIR"/base_* 2>/dev/null); do
    if [ "$(stat -c %Y "$d")" -le "$TARGET_EPOCH" ]; then BASE="$d"; break; fi
  done
  [ -z "$BASE" ] && { echo "nenhum base backup concluído antes de '$TARGET_TIME' em $BACKUP_DIR (o mais antigo é posterior ao alvo)"; exit 1; }
fi
[ -z "$BASE" ] && { echo "nenhum base backup em $BACKUP_DIR"; exit 1; }
echo "base backup: $BASE"
echo "target:      $TARGET_TIME"

rm -rf "$RESTORE_DIR"
mkdir -p "$RESTORE_DIR"
tar -xzf "$BASE/base.tar.gz" -C "$RESTORE_DIR"
[ -f "$BASE/pg_wal.tar.gz" ] && tar -xzf "$BASE/pg_wal.tar.gz" -C "$RESTORE_DIR/pg_wal"
chmod 700 "$RESTORE_DIR"

cat > "$RESTORE_DIR/postgresql.auto.conf" <<EOF
restore_command = 'cp $WAL_ARCHIVE_DIR/%f %p'
recovery_target_action = 'promote'

# OPERAÇÃO ZERO PENDÊNCIAS (Bloco 2, 2026-09-12) — achado real: sem isto, a
# recuperação abortava sempre com "insufficient parameter settings" porque
# o Postgres recusa replay de WAL se parâmetros que afetam memória
# compartilhada (max_connections e os que seguem) forem MENORES do que os
# que estavam ativos no primário no momento do backup — são fixados no
# início do cluster, não algo que o WAL possa "reduzir" com segurança.
# Valores aqui espelham docker/postgresql.conf (o que o primário realmente
# usa); se o primário mudar esses valores, este arquivo precisa acompanhar.
max_connections = 200
max_wal_senders = 10
max_replication_slots = 10
max_prepared_transactions = 0
max_locks_per_transaction = 64
EOF
if [ "$TARGET_TIME" != "latest" ]; then
  echo "recovery_target_time = '$TARGET_TIME'" >> "$RESTORE_DIR/postgresql.auto.conf"
  echo "recovery_target_inclusive = on"        >> "$RESTORE_DIR/postgresql.auto.conf"
fi
touch "$RESTORE_DIR/recovery.signal"

echo
chown -R postgres:postgres "$RESTORE_DIR" 2>/dev/null || true
echo "Diretório pronto. Suba um Postgres efêmero apontando para ele, ex.:"
echo "  (pg_ctl recusa rodar como root — no container de backup use su-exec postgres)"
echo "  su-exec postgres pg_ctl -D $RESTORE_DIR -o '-p 5599' -l /tmp/pitr.log start"
echo "  # aguarde 'database system is ready to accept read-only connections' → 'promote'"
echo "  psql -p 5599 -d techdriver_db -c 'SELECT now(), count(*) FROM audit_logs'"
