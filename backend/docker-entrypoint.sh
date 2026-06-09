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

# Aguarda o PostgreSQL estar pronto
echo "⏳ Aguardando PostgreSQL em ${DB_HOST}:${DB_PORT}..."
until pg_isready -h "${DB_HOST:-postgres}" -p "${DB_PORT:-5432}" -U "${DB_USERNAME:-techdriver}" > /dev/null 2>&1; do
  echo "   PostgreSQL ainda não está pronto. Aguardando 2s..."
  sleep 2
done
echo "✅ PostgreSQL pronto!\n"

# Roda o seed (idempotente — cria tabelas + dados iniciais se não existirem)
echo "🌱 Executando seed..."
node dist/database/seeds/run-seeds.js

echo ""
echo "🚀 Iniciando TechDriver API na porta ${PORT:-3001}..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

exec node dist/main
