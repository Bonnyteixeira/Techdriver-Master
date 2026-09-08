#!/usr/bin/env bash
# Gate Final de Certificação Definitiva — Mapa de Calor Enterprise.
# Orquestra os harnesses de segurança / RBAC / multi-tenant / observabilidade
# contra API + Postgres + Redis + BullMQ reais. Cada script seeda e limpa os
# próprios dados. Espaçamento entre scripts respeita o throttle de /auth/* (por IP).
set -u
cd "$(dirname "$0")/../../.."
DIR=scripts/audit/gate-mapa-calor-enterprise
LEG=scripts/audit/gate-mapa-calor
OUT=$DIR/gate-definitivo-log.txt
: > "$OUT"

run () {
  local label="$1"; shift
  echo "" | tee -a "$OUT"
  echo "═══════════════════════════════════════════════════════" | tee -a "$OUT"
  echo "▶ $label" | tee -a "$OUT"
  echo "═══════════════════════════════════════════════════════" | tee -a "$OUT"
  TS_NODE_TRANSPILE_ONLY=1 npx ts-node -r tsconfig-paths/register "$@" 2>&1 | tee -a "$OUT"
  echo "[exit ${PIPESTATUS[0]}] $label" | tee -a "$OUT"
  sleep 65
}

run "SEGURANÇA — rotas novas (IDOR/JWT/SQLi/mass-assign/cache-poison/pollution/enum/escalação)" $DIR/seguranca.ts
run "OFENSIVO — rota legada /corridas/heatmap" $LEG/ofensivo.ts
run "RBAC — 9 papéis (rede vs franquia, IDOR fail-closed, paridade)" $LEG/rbac-seguranca.ts
run "RBAC — SUPPORT_ADMIN (complemento do prompt)" $DIR/gate-final-support-admin.ts
run "OBSERVABILIDADE — métricas Prometheus + cache hit/miss + /heatmap/status" $DIR/observabilidade.ts

echo "" | tee -a "$OUT"
echo "FIM — $(date -u +%Y-%m-%dT%H:%M:%SZ)" | tee -a "$OUT"
