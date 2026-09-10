#!/usr/bin/env bash
# Gate Enterprise Cercas Geográficas — orquestrador.
# Infra real: Postgres + Redis + BullMQ + JWT + multi-tenant + WebSocket. Sem mocks.
set -u
cd "$(dirname "$0")/../../.."
DIR=scripts/audit/gate-geofences-enterprise
OUT=$DIR/gate-log.txt
: > "$OUT"
RS=$(docker exec techdriver_backend printenv JWT_SECRET)
export JWT_SECRET="$RS"
export METRICS_TOKEN=$(docker exec techdriver_backend printenv METRICS_TOKEN)
export DB_PASSWORD=$(grep '^DB_PASSWORD' .env | cut -d= -f2)
# Redis — mesmo container do backend, via a porta publicada no host (ETAPA 10).
# backend/.env já traz REDIS_HOST/PORT/PASSWORD apontando para a porta publicada.
export REDIS_HOST=$(grep '^REDIS_HOST=' .env | cut -d= -f2 | tr -d '\r'); export REDIS_HOST=${REDIS_HOST:-127.0.0.1}
export REDIS_PORT=$(grep '^REDIS_PORT=' .env | cut -d= -f2 | tr -d '\r'); export REDIS_PORT=${REDIS_PORT:-6382}
export REDIS_PASSWORD=$(grep '^REDIS_PASSWORD=' .env | cut -d= -f2 | tr -d '\r')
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

run "E1 · ARQUITETURA (SOLID / transaction boundaries / SoT)"              arquitetura.ts
run "C1 · FUNCIONALIDADE (polígono/círculo/cidade-inteira/extremos)"       funcionalidade.ts
run "C2 · SEGURANÇA (ofensiva)"                                            seguranca.ts
run "E2 · SEGURANÇA AVANÇADA (XSS/CSRF/replay/cache-poison/DoS)"           seguranca-avancada.ts
run "C3 · RBAC (10 papéis)"                                                rbac.ts
run "C4 · MULTI-TENANT"                                                    multitenant.ts
run "C5 · GEOMETRIA (auditoria matemática · 10k vértices)"                 geometria.ts
run "C6 · REGRAS OPERACIONAIS (bug crítico — corridas reais · ciclo completo)" regras-operacionais.ts
run "C7 · INTEGRAÇÃO TARIFAS DINÂMICAS (geoEscopo)"                        dynamic-fares-integracao.ts
run "C8 · CENTRAL DE INTELIGÊNCIA URBANA (WebSocket urban.updated)"        inteligencia-urbana.ts
run "C9+C12 · AUDITORIA + OBSERVABILIDADE (trilha/cadeia/métricas)"        observabilidade.ts
run "E10 · CACHE (invalidação cross-réplica via Redis pub/sub)"           cache.ts
run "C10+C11 · PERFORMANCE / ESCALA (500 tenants · 100k cercas)"           performance-escala.ts
run "ACHADO · HASH CHAIN CONCORRENTE (100/500/1000)"                       hashchain.ts

echo "" | tee -a "$OUT"
echo "FIM — $(date -u +%Y-%m-%dT%H:%M:%SZ)" | tee -a "$OUT"
