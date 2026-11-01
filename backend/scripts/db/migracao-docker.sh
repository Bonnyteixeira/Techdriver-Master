#!/usr/bin/env sh
# Roda o CLI de migrations do TypeORM (código-fonte em src/, via ts-node) do
# host contra o Postgres da stack Docker, com o papel migrator do container.
# Nenhum segredo é impresso.
#   cd backend && sh scripts/db/migracao-docker.sh run|revert|show
# Usa o Postgres DIRETO (127.0.0.1:5434), nunca o PgBouncer.
set -e
cd "$(dirname "$0")/../.."

ACAO="${1:-show}"
case "$ACAO" in run|revert|show) ;; *) echo "uso: $0 run|revert|show" >&2; exit 2 ;; esac

DB_MIGRATION_USERNAME="$(docker exec techdriver_backend printenv DB_MIGRATION_USERNAME)"
DB_MIGRATION_PASSWORD="$(docker exec techdriver_backend printenv DB_MIGRATION_PASSWORD)"
DB_NAME="$(docker exec techdriver_backend printenv DB_NAME)"
export DB_MIGRATION_USERNAME DB_MIGRATION_PASSWORD DB_NAME
export DB_MIGRATION_HOST="${DB_MIGRATION_HOST:-127.0.0.1}"
export DB_MIGRATION_PORT="${DB_MIGRATION_PORT:-5434}"

exec node_modules/.bin/ts-node -r tsconfig-paths/register ./node_modules/typeorm/cli.js "migration:$ACAO" -d src/database/typeorm.config.ts
