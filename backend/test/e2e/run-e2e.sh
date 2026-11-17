#!/usr/bin/env sh
# Roda a suíte e2e contra a stack Docker local, exportando os segredos a
# partir dos próprios containers SEM imprimi-los.
#   cd backend && sh test/e2e/run-e2e.sh [args extras do jest]
# Pré-requisito: docker compose up (techdriver_backend e techdriver_postgres).
set -e
cd "$(dirname "$0")/../.."

JWT_SECRET="$(docker exec techdriver_backend printenv JWT_SECRET)"
E2E_DB_USER="$(docker exec techdriver_backend printenv DB_MIGRATION_USERNAME)"
E2E_DB_PASSWORD="$(docker exec techdriver_backend printenv DB_MIGRATION_PASSWORD)"
E2E_DB_NAME="$(docker exec techdriver_backend printenv DB_NAME)"
export JWT_SECRET E2E_DB_USER E2E_DB_PASSWORD E2E_DB_NAME
# Papel da APLICAÇÃO (techdriver_app, sujeito à RLS) — para as provas de banco
# que precisam da política valendo (o migrator é dono das tabelas e a ignora).
# É o usuário com que o PgBouncer abre as conexões de servidor do backend.
E2E_APP_DB_USER="$(docker exec techdriver_pgbouncer printenv DB_USER)"
E2E_APP_DB_PASSWORD="$(docker exec techdriver_pgbouncer printenv DB_PASSWORD)"
export E2E_APP_DB_USER E2E_APP_DB_PASSWORD
# Postgres direto (porta publicada pelo compose em 127.0.0.1:5434) — o
# PgBouncer recusa conexões de script ("bouncer config error").
export E2E_DB_HOST="${E2E_DB_HOST:-127.0.0.1}"
export E2E_DB_PORT="${E2E_DB_PORT:-5434}"
export E2E_API_URL="${E2E_API_URL:-http://127.0.0.1:3001/api/v1}"

exec node_modules/.bin/jest --config test/e2e/jest-e2e.config.ts "$@"
