#!/bin/sh
# ─────────────────────────────────────────────────────────────
#  TechDriver Backend — Docker Entrypoint
#  Executado antes de iniciar o processo NestJS em produção.
#  Aguarda o PostgreSQL, roda o seed e sobe a aplicação.
# ─────────────────────────────────────────────────────────────

set -e

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  TechDriver Backend — Iniciando..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# GATE 6 (F-04): as migrations conectam no PostgreSQL PRIMÁRIO com o papel
# privilegiado (migrator), não no PgBouncer nem com o papel techdriver_app.
# DB_MIGRATION_* vêm do docker-compose.gate6.yml; sem eles, cai no DB_* (dev).
MIG_HOST="${DB_MIGRATION_HOST:-${DB_HOST:-postgres}}"
MIG_PORT="${DB_MIGRATION_PORT:-${DB_PORT:-5432}}"
MIG_USER="${DB_MIGRATION_USERNAME:-${DB_USERNAME:-techdriver}}"

echo "⏳ Aguardando PostgreSQL em ${MIG_HOST}:${MIG_PORT}..."
until pg_isready -h "${MIG_HOST}" -p "${MIG_PORT}" -U "${MIG_USER}" > /dev/null 2>&1; do
  echo "   PostgreSQL ainda não está pronto. Aguardando 2s..."
  sleep 2
done
echo "✅ PostgreSQL pronto!\n"

# Aplica migrations pendentes (schema é gerenciado por migrations, não por synchronize)
echo "🔧 Executando migrations (papel migrator)..."
node ./node_modules/typeorm/cli.js migration:run -d dist/database/typeorm.config.js

# Roda o seed apenas quando explicitamente habilitado (TD-C01 — Remediação
# Go-Live). Antes, o seed rodava a cada start do container e, sem
# MASTER_ADMIN_PASSWORD/SUPER_ADMIN_PASSWORD, criava admins com senha pública.
# Agora o provisionamento inicial é uma ação deliberada: RUN_SEEDS=true.
if [ "${RUN_SEEDS:-false}" = "true" ]; then
  echo "🌱 Executando seed (RUN_SEEDS=true)..."
  node dist/database/seeds/run-seeds.js
else
  echo "⏭️  Seed pulado (defina RUN_SEEDS=true para provisionar dados iniciais)."
fi

echo ""
echo "🚀 Iniciando TechDriver API na porta ${PORT:-3001}..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

exec node dist/main
