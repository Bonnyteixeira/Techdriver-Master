#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — Retenção e arquivamento de logs (F-13)
#  Rodado pelo container `backup` (crond) uma vez por dia.
#
#  Política (doc/MONITORING §36):
#    ai_logs / urban_events / ride_events  → arquiva e PODA além da janela
#    siem_events / security_panic_events   → arquiva, NÃO poda (5 anos, segurança)
#    audit_logs                            → intocável (imutável, F-05)
#
#  Nada é apagado sem antes ser escrito em NDJSON no diretório de arquivo
#  (RETENTION_ARCHIVE_DIR — em produção sincronizado para object storage com
#  object-lock via OFFSITE_CMD).
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

ARCHIVE_DIR="${RETENTION_ARCHIVE_DIR:-/var/lib/postgresql/backups/retention}"
STAMP="$(date -u +%Y%m%d)"
PSQL="psql -h ${PGHOST:-postgres} -U ${PGUSER:-techdriver} -d ${PGDATABASE:-techdriver_db} -tA"
mkdir -p "$ARCHIVE_DIR"

# tabela | coluna_data | dias | modo(prune|keep)
POLICY="
ai_logs|created_at|90|prune
urban_events|created_at|180|prune
ride_events|created_at|365|prune
siem_events|created_at|3650|keep
security_panic_events|created_at|3650|keep
"

echo "$POLICY" | while IFS='|' read -r TABLE COL DAYS MODE; do
  [ -z "$TABLE" ] && continue
  HAS=$($PSQL -c "SELECT 1 FROM information_schema.columns WHERE table_name='$TABLE' AND column_name='$COL'")
  [ "$HAS" = "1" ] || { echo "  (pulado: $TABLE.$COL não existe)"; continue; }

  N=$($PSQL -c "SELECT count(*) FROM $TABLE WHERE $COL < now() - interval '$DAYS days'")
  [ "$N" -gt 0 ] || { echo "  $TABLE: 0 fora da janela de ${DAYS}d"; continue; }

  OUT="$ARCHIVE_DIR/${TABLE}_${STAMP}.ndjson"
  $PSQL -c "\copy (SELECT row_to_json(t) FROM (SELECT * FROM $TABLE WHERE $COL < now() - interval '$DAYS days') t) TO '$OUT'"
  echo "  $TABLE: arquivadas $N linha(s) > ${DAYS}d → $OUT"

  if [ "$MODE" = "prune" ]; then
    $PSQL -c "DELETE FROM $TABLE WHERE $COL < now() - interval '$DAYS days'" >/dev/null
    echo "  $TABLE: podadas $N linha(s)"
  else
    echo "  $TABLE: retidas (política de segurança — 5 anos)"
  fi
done

# integridade da trilha de auditoria — alerta se a cadeia quebrou
CHAIN=$($PSQL -c "SELECT ok FROM audit_logs_verify_chain()")
if [ "$CHAIN" != "t" ]; then
  [ -n "${ALERT_WEBHOOK_URL:-}" ] && curl -sf -X POST "$ALERT_WEBHOOK_URL" -H 'Content-Type: application/json' \
    -d '{"text":"🔴 [TechDriver] Cadeia de hash da trilha de auditoria QUEBRADA (F-05) — investigar adulteração"}' >/dev/null 2>&1 || true
  echo "  ⚠️  audit_logs_verify_chain() = false — cadeia adulterada!"
  exit 1
fi
echo "  audit_logs: cadeia de hash íntegra"

[ -n "${OFFSITE_CMD:-}" ] && { echo "  offsite: $OFFSITE_CMD"; eval "$OFFSITE_CMD"; } || true
