# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TechDriver is a SaaS Multi-Tenant urban mobility platform. A single codebase serves multiple operation modes: own units, franchises, and White Label partners. Each city/operation is a **Tenant** — fully isolated data via `tenant_id` column on every operational table.

The monorepo has four deployable apps:
- `backend/` — NestJS REST API + WebSocket (port 3001)
- `frontend/` (root `vite.config.ts`) — React admin panel / Painel Master (port 5173)
- `mobile/` — Expo/React Native unified passenger+driver app

---

## Commands

### Backend (NestJS)
```bash
cd backend
npm run start:dev          # watch mode
npm run build              # compile to dist/
npm run lint               # eslint *.ts
npm run test               # jest
npm run test:watch         # jest --watch
npm run test:cov           # coverage

# TypeORM migrations (ts-node path resolution required)
npm run migration:generate -- src/database/migrations/MigrationName
npm run migration:run
npm run migration:revert

# Seeds
npm run seed               # ts-node (dev)
npm run seed:prod          # from dist/ (prod)
```

### Frontend / Painel Master (root)
```bash
npm run dev                # Vite dev server — port 5173
npm run build              # TypeScript compile + Vite bundle → dist/
npm run preview            # preview the production build
```

### Mobile (Expo)
```bash
cd mobile
npm start                  # Expo dev server
npm run android
npm run ios
npm run type-check         # tsc --noEmit
```

### Full stack via Docker
```bash
docker compose up -d --build   # postgres + redis + backend + frontend
docker compose logs -f
docker compose down -v         # full reset (destroys volumes)
```

---

## Environment Setup

Copy `backend/.env.example` to `backend/.env`. Required variables:

| Variable | Purpose |
|---|---|
| `DB_HOST/PORT/USERNAME/PASSWORD/DB_NAME` | PostgreSQL (defaults work with docker-compose) |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Must be changed in production |
| `REDIS_HOST` / `REDIS_PORT` | Redis for cache/queues |
| `RESEND_API_KEY` | Set to `disabled` to skip emails in dev |

The frontend Vite dev server proxies `/api` and `/socket.io` to `http://localhost:3001` automatically (see root `vite.config.ts`).

---

## Architecture

### Multi-Tenancy
Every entity in the operational domain has a `tenantId: string` column. Queries **must** always scope by `tenantId` — never return cross-tenant data. `MASTER_ADMIN` / `SUPER_ADMIN` roles bypass tenant scoping and operate globally.

### RBAC (Roles)
Defined in `backend/src/roles/roles.enum.ts`:
- `MASTER_ADMIN`, `SUPER_ADMIN` — global platform control
- `FINANCIAL_ADMIN`, `SUPPORT_ADMIN`, `AUDITOR_ADMIN` — master-level functional roles
- `TENANT_ADMIN`, `MANAGER` — per-tenant administration
- `FRANCHISEE` — franchise portal access
- `DRIVER`, `PASSENGER` — end-user mobile roles

Guards: `RolesGuard` (`backend/src/common/guards/roles.guard.ts`) checks `@Roles()` decorator metadata.

### Authentication
JWT (15 min) + Refresh Token (7 days) via Passport strategies in `backend/src/auth/`. MFA (TOTP/speakeasy) is optional per user. `MASTER_ADMIN` without MFA configured is allowed in (recent fix — see commit history).

### Backend Module Pattern
Each domain is a NestJS module in `backend/src/<domain>/` containing: `*.module.ts`, `*.service.ts`, `*.controller.ts`, `entities/*.entity.ts`, `dto/`. Key domains: `tenants`, `users`, `corridas`, `motoristas`, `passageiros`, `payments`, `wallets`, `notifications`, `messaging`, `tracking`.

### Frontend Module Pattern
The admin panel (`frontend/src/`) is organized by feature module under `src/modules/<module-name>/pages/`. Routes are all declared in `frontend/src/routes/index.tsx`. Shared code lives in `src/components/`, `src/contexts/`, `src/hooks/`, `src/services/`, `src/utils/`.

### Corrida (Ride) Lifecycle
`SOLICITADA → BUSCANDO_MOTORISTA → MOTORISTA_ACEITO → MOTORISTA_A_CAMINHO → MOTORISTA_CHEGOU → EM_ANDAMENTO → FINALIZADA` (or `CANCELADA` at any point before finalization). Defined in `backend/src/corridas/entities/corrida.entity.ts`.

### Real-time
WebSocket via `socket.io` / `@nestjs/websockets`. The frontend connects through the Vite proxy (`/socket.io → localhost:3001`).

### Tenant Types
`TenantType` enum (in `backend/src/tenants/entities/tenant.entity.ts`): `PROPRIA` (own unit), `FRANQUIA` (franchise), `WHITE_LABEL`. White Label tenants carry branding fields (`appName`, `primaryColor`, `logoUrl`, etc.).

### Database
PostgreSQL via TypeORM. `synchronize: false` — all schema changes go through migration files in `backend/src/database/migrations/`. Config at `backend/src/database/typeorm.config.ts`.
