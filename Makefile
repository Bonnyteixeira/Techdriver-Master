# ─────────────────────────────────────────────────────────────
#  TechDriver — Makefile de atalhos
#  Uso: make <comando>
# ─────────────────────────────────────────────────────────────

.PHONY: up down build logs restart reset shell-backend shell-db ps

## Sobe todos os serviços em background (com build)
up:
	docker compose up -d --build

## Sobe apenas o banco e o backend (sem rebuild do frontend)
up-dev:
	docker compose up -d postgres redis backend

## Para todos os serviços (mantém volumes)
down:
	docker compose down

## Para e remove volumes (reset total do banco)
reset:
	docker compose down -v
	docker compose up -d --build

## Reconstrói as imagens sem usar cache
build:
	docker compose build --no-cache

## Acompanha os logs de todos os serviços
logs:
	docker compose logs -f

## Logs apenas do backend
logs-backend:
	docker compose logs -f backend

## Logs apenas do frontend
logs-frontend:
	docker compose logs -f frontend

## Logs apenas do postgres
logs-db:
	docker compose logs -f postgres

## Reinicia um serviço específico: make restart s=backend
restart:
	docker compose restart $(s)

## Status dos containers
ps:
	docker compose ps

## Abre shell no container do backend
shell-backend:
	docker compose exec backend sh

## Abre psql no banco
shell-db:
	docker compose exec postgres psql -U techdriver -d techdriver_db

## Roda as migrations do TypeORM dentro do container backend
migrate:
	docker compose exec backend npm run migration:run

## Roda os seeds dentro do container backend
seed:
	docker compose exec backend npm run seed

## Desenvolvimento local sem Docker (instala deps e sobe ambos)
dev:
	@echo "Iniciando backend..."
	@cd backend && npm run start:dev &
	@echo "Iniciando frontend..."
	@npm run dev

## Roda os testes unitários do backend
test:
	cd backend && npm test

## Roda testes com cobertura
test-cov:
	cd backend && npm run test:cov

## Verifica lint do backend
lint:
	cd backend && npm run lint

## Checagem completa de CI local (lint + testes + build frontend)
ci:
	@echo "── Lint backend ────────────────────────"
	cd backend && npm run lint
	@echo "── Testes backend ──────────────────────"
	cd backend && npm test -- --passWithNoTests
	@echo "── Build frontend ──────────────────────"
	VITE_API_BASE_URL=/api/v1 npm run build
	@echo "✅ CI local aprovado!"
