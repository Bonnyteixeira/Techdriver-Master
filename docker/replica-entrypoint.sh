#!/bin/sh
# Gate 12.1 (FASE 6) — sobe um hot standby por streaming a partir do primary.
set -e
DATA=/var/lib/postgresql/data

if [ ! -s "$DATA/PG_VERSION" ]; then
  echo "[replica] data dir vazio — pg_basebackup de ${PRIMARY_HOST}:${PRIMARY_PORT} ..."
  until pg_isready -h "$PRIMARY_HOST" -p "$PRIMARY_PORT" -U replicator >/dev/null 2>&1; do
    echo "[replica] aguardando primary aceitar replicação..."; sleep 3
  done
  rm -rf "$DATA"/* 2>/dev/null || true
  PGPASSWORD="$PGPASSWORD" pg_basebackup \
    -h "$PRIMARY_HOST" -p "$PRIMARY_PORT" -U "$REPL_USER" \
    -D "$DATA" -Fp -Xs -P -R
  echo "[replica] basebackup concluído — modo standby (standby.signal)."
  chmod 700 "$DATA"
fi

echo "[replica] iniciando Postgres (hot standby)..."
exec postgres -c hot_standby=on -c listen_addresses='*'
