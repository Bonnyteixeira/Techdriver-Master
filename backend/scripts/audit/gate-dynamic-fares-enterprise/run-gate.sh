#!/usr/bin/env bash
# Gate Enterprise Tarifas Dinâmicas — orquestrador (plano de correção definitiva).
# Infra real: Postgres + Redis + BullMQ + JWT + multi-tenant. Sem mocks.
set -u
cd "$(dirname "$0")/../../.."
DIR=scripts/audit/gate-dynamic-fares-enterprise
OUT=$DIR/gate-log.txt
: > "$OUT"
RS=$(docker exec techdriver_backend printenv JWT_SECRET)
export JWT_SECRET="$RS"
export DB_PASSWORD=$(grep '^DB_PASSWORD' .env | cut -d= -f2)
export METRICS_TOKEN=$(docker exec techdriver_backend printenv METRICS_TOKEN)
export TS_NODE_TRANSPILE_ONLY=1

run () {
  local label="$1"; local file="$2"
  echo "" | tee -a "$OUT"
  echo "═══════════════════════════════════════════════════════════" | tee -a "$OUT"
  echo "▶ $label" | tee -a "$OUT"
  echo "═══════════════════════════════════════════════════════════" | tee -a "$OUT"
  npx ts-node -r tsconfig-paths/register "$DIR/$file" 2>&1 | grep -Ev '^\[90m|PARAMETERS|query:' | tee -a "$OUT"
  echo "[exit ${PIPESTATUS[0]}] $label" | tee -a "$OUT"
}

run "C1 · FUNCIONALIDADE (inclui prioridade/valor-fixo/geo/config)" funcionalidade.ts
run "C2 · SEGURANÇA (ofensiva)"                                     seguranca.ts
run "C3 · RBAC (10 papéis)"                                         rbac.ts
run "C4 · MULTI-TENANT"                                             multitenant.ts
run "C5 · INTEGRIDADE FINANCEIRA (12 casos, diff R\$0,00)"          financeiro.ts
run "C8 · OBSERVABILIDADE (8 métricas + trilha + cadeia)"           observabilidade.ts
run "C6+C7+ACHADO 10 · PERFORMANCE / ESCALA NACIONAL (5000 tenants)" performance-escala.ts
run "ACHADO 1 · HASH CHAIN CONCORRENTE (100/500/1000)"              hashchain.ts

echo "" | tee -a "$OUT"
echo "FIM — $(date -u +%Y-%m-%dT%H:%M:%SZ)" | tee -a "$OUT"
