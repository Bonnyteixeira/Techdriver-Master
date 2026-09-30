#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Passo 3 — primeiro backup OFFSITE + ensaio de restauração (1 comando).
#
#    bash scripts/golive/03-offsite-ensaio.sh            # na VPS, via SSH (padrão)
#    GOLIVE_LOCAL=1 bash scripts/golive/03-offsite-ensaio.sh   # stack local (docker compose daqui)
#
#  full → wal → restore-test, todos contra o bucket real:
#    1. td-backup.sh full         snapshot local (base + dump + sha256)
#    2. td-offsite.sh full        envia cifrado (rclone crypt) + cryptcheck
#    3. td-offsite.sh wal         envia o WAL arquivado (RPO do PITR)
#    4. td-offsite.sh restore-test baixa o dump mais recente DO BUCKET e confere o sha256
#    5. pg_restore --list          prova que o dump baixado é legível (não só íntegro)
#  Qualquer falha → exit ≠ 0.
# ─────────────────────────────────────────────────────────────────────────────
source "$(dirname "$0")/_comum.sh"

ENSAIO='
set -euo pipefail
/scripts/td-offsite.sh enabled || { echo "✖ offsite DESLIGADO — preencha OFFSITE_S3_* e OFFSITE_CRYPT_* no .env e recrie o container backup"; exit 1; }
echo "▶ 1/5 snapshot local";       /scripts/td-backup.sh full
echo "▶ 2/5 offsite full";         /scripts/td-offsite.sh full
echo "▶ 3/5 offsite wal";          /scripts/td-offsite.sh wal
ALVO=/tmp/td-restore-ensaio-$(date +%s); rm -rf "$ALVO"
echo "▶ 4/5 restore-test (bucket → $ALVO)"; /scripts/td-offsite.sh restore-test "$ALVO"
D=$(ls "$ALVO"/dump_*.dump | tail -1)
echo "▶ 5/5 pg_restore --list $D"
N=$(pg_restore --list "$D" | grep -c "TABLE DATA")
[ "$N" -gt 100 ] || { echo "✖ dump com só $N tabelas de dados"; exit 1; }
echo "✔ dump do bucket legível: $N tabelas com dados"
rm -rf "$ALVO"
/scripts/td-backup.sh status
'

if [ "${GOLIVE_LOCAL:-0}" = 1 ]; then
  passo "Ensaio offsite na stack LOCAL"
  docker exec -i "${TD_BACKUP_CONTAINER:-techdriver_backup}" bash -c "$ENSAIO"
else
  carregar_conf VPS_IP CHAVE_DEPLOY
  passo "Ensaio offsite na VPS $VPS_IP"
  ssh_deploy "cd '$APP_DIR' && $COMPOSE_REMOTO exec -T backup bash -c $(printf '%q' "$ENSAIO")"
fi
ok "full + wal + restore-test contra o bucket: OK"
