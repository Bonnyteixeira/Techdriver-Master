# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TechDriver is a SaaS Multi-Tenant urban mobility platform. A single codebase serves multiple operation modes: own units, franchises, and White Label partners. Each city/operation is a **Tenant** — fully isolated data via `tenant_id` column on every operational table.

The monorepo has two deployable apps:
- `backend/` — NestJS REST API + WebSocket (port 3001)
- `frontend/` (root `vite.config.ts`) — React admin panel / Painel Master (port 5173)
- `site/` — public institutional website, the **entry point** of the system (standalone Vite + React app with its own `package.json`, port 5174). Its "Área do Cliente" button links to the panel login (`VITE_PAINEL_URL`, default `http://localhost:5173/login`). Imported from `github.com/Bonnyteixeira/Site-Techdriver` @ `72f0f7f`; excluded from the root `tsconfig.json`, ESLint and `.dockerignore`, and isolated from the root PostCSS/Tailwind config. **All site text/images are edited from the panel** (module `site-institucional`, Matriz-only, see below) — never hardcode copy in `site/components` again: add the field to `backend/src/site-content/site-content.secoes.ts`, run `npm run site:padrao` (backend) to regenerate `site/content/padrao.json`, and read it with `useSecao()`

**Site Institucional module** (`backend/src/site-content`, `frontend/src/modules/site-institucional`, sidebar item between Usuários Administrativos and Plataforma & Integrações, `MASTER_ROLES` only). One schema file (`site-content.secoes.ts`, 49 sections) drives the panel forms (generic `CampoEditor`/`SecaoEditor`, no per-section screen), server-side validation (`site-content.schema.ts` — whitelisted links/images/icons, size caps) and the site defaults. Draft → publish model: `site_content` (rascunho/publicado per section), `site_content_versions` (full snapshot per publish, restore = back to draft), `site_media` (images via `StorageService`, served by `GET /public/site-media/:id`, magic-byte check, SVG refused, in-use images can't be deleted), `site_leads` (the site forms — before this they only simulated sending; honeypot + 5/min/IP). **Social networks are NOT a site table**: the site reads `company_social_links` (Matriz row) — the same source as the app's "Sobre" screen, so a network saved once shows on both. Public endpoints live in `SiteContentPublicController` (registered in `rbac-coverage.spec.ts`); the site's nginx proxies only `/api/v1/public/`. Panel "Páginas" tab has a live preview: the site in an iframe (`?preview=1`) accepts drafts via `postMessage` only from the panel origin. E2E harness: `backend/scripts/audit/site-institucional/e2e.mjs` (33/33 against real API+Postgres)

A unified Expo/React Native mobile app (passenger + driver) is planned but not yet started — the previous `mobile/` scaffold was removed. Mobile work is intentionally last on the roadmap (see `doc/ROADMAP.md`) — it depends on the admin-panel modules being wired to real APIs first.

### Product documentation (`doc/`)

`doc/` holds the authoritative **product/business** spec (PRD, architecture, business rules, DB schema, permissions matrix, integrations, financial rules, security, testing strategy, API spec, deploy, monitoring, mobile spec, master-panel spec, franchise manual, events catalog). Some filenames on disk are Windows-8.3-truncated (e.g. `DEPLOY~1.MD`, `MASTER~1.MD`) — open them to find the real title, don't guess from the filename.

The product docs describe a broader/aspirational target than what's implemented today, and disagree with the actual code in a few places. **When code and `doc/` conflict, the code is authoritative** for engineering decisions — see the reconciliation checklist in `doc/ROADMAP.md` Fase 0 (ORM is TypeORM, not the Prisma the DB doc mentions; the roles enum below is canonical, not the three different role lists in the permissions docs; the ride-lifecycle enum below is canonical). Don't silently follow a doc detail that contradicts the running code — flag it and check `doc/ROADMAP.md` first.

### Current implementation status (frontend ↔ backend)

The admin panel ships **31 feature modules** (`frontend/src/modules/*`, routed in `frontend/src/routes/index.tsx`), but most are not yet wired to the real API:

- **Real** (uses real backend services throughout): `categorias`, `tarifas-dinamicas` (`backend/src/dynamic-fares` — day/time-window surcharge rules; not the same concept as `pricing-rules`, see below), `usuarios-administrativos` (two screens — user list/create/edit over `backend/src/users`, plus `pages/cargos.tsx` for per-franchise custom roles via `backend/src/admin-cargos`; restricted client-side to `MASTER_ADMIN`/`SUPER_ADMIN`/`SUPPORT_ADMIN`, matching the real `@Roles` guards — not the same thing as `recursos-humanos`, which is about HR/employees — CPF, address, admission date — a deliberately separate, independent module (see below, now real too). A cargo carries a `permissoesPadrao` module/subpage permission tree (`frontend/src/lib/modulosPermissao.ts` — same 28-module taxonomy as the wizard and the RH mock, but its own independent source); a user optionally loads a snapshot of that into its own `permissoes` field (editable afterwards, not a live reference to the cargo). `ModuleAccessGuard` checks `user.permissoes[moduleId]?.habilitado` in addition to `tenant.enabledModules` — real enforcement, not just a stored/displayed checkbox tree; a user with no `permissoes` configured (the default) is unrestricted, same fallback philosophy as tenants with no `enabledModules`. **`UsersModule` had to be marked `@Global()`** for this — `ModuleAccessGuard` (in the already-`@Global()` `AccessControlModule`) now injects `UsersService`, and a guard consumed via `@UseGuards()` across every controller needs its dependencies in the global provider pool, not just locally imported by the module that declares the guard (`TenantsModule` was already global for the same reason). **`PATCH /users/:id` was missing `@Roles`** before this — any authenticated user could edit any other user (including their own role) — fixed to require `MASTER_ADMIN`/`SUPER_ADMIN`, confirmed safe via grep (zero frontend consumers of that route existed yet). **`franquias`** (Listagem, Detalhes and the full 11-step Cadastro wizard are wired end-to-end — `/master/franchises`, `/tenants/:id`, `/franchisees/royalty/:tenantId`, `/master/tenants/:id/settings`, `/master/integrations/*`, `/users`, `/audit-logs`. The `Tenant`, `FranchiseeRoyalty` and `DriverBillingPlan` entities were extended — not the frontend cut down — to match what the wizard/doc actually need; see `doc/ROADMAP.md` Fase 2 item 1 for the full field list). Connectivity tests for every integration provider (Google Maps, Asaas/Mercado Pago/Pagar.me/Stripe, OpenAI/Anthropic/Gemini/OpenRouter, Evolution API/Z-API/Meta Cloud API) call the real provider API via `backend/src/integrations/` — no simulated success. WhatsApp QR pairing is real for Evolution API and Z-API (create/connect instance, poll connection state); Meta Cloud API and unlisted ("Outro") providers honestly report that QR/auto-test isn't applicable to them, since there's no generic way to validate an unspecified API. `Tenant.enabledModules` is enforced by `ModuleAccessGuard` (`backend/src/common/guards/module-access.guard.ts`) on every controller that maps 1:1 to a wizard module id and already exists (`motoristas`, `veiculos`, `passageiros`, `corridas`, `payments`→`pagamentos`, `contracts`→`juridico-contratos`, `cupons`→`marketing-promocoes`, `marketplace`, `corporate`→`corporativo`, `custom-services`→`servicos-personalizados`, `security`→`seguranca`, `dynamic-fares`→`tarifas-dinamicas`); Matrix-level roles always bypass it, and a tenant with no `enabledModules` configured (legacy/never ran the wizard) is left fully open rather than locked out. **`service-categories`→`categorias` used to be in this list but is now in `MODULOS_SEMPRE_LIBERADOS` (`module-access.guard.ts`) — always allowed regardless of `enabledModules`/`permissoes`, mirrored in the frontend `useVisibilidadeModulos` and added to the wizard's BASICA preset.** Reason: franchise homologation is hard-blocked until "≥1 categoria de corrida ativa" (`TenantsService.getActivationReadiness`), and that category is created in the franchise's own panel — a wizard/preset that omitted `categorias` (BASICA did) left the unit permanently un-activatable (franqueado opened the form, saved, got a 403, could never create the required category). Same "infrastructure every franchise needs, not an optional toggle" reasoning as `dashboard-corporativo`/`gestao-operacional`. (`contabilidade` joined this list too, see below — `ModuleAccessGuard` needed no changes, it already matches any `@RequireModule()` id generically against the same wizard taxonomy).
  `corporativo`/`multi-empresa`, `servicos-personalizados`, `marketplace` and `seguranca-risco` joined this list in a later pass (Fase 3 of `doc/ROADMAP.md` — the "5 domínios sem backend" the `analytics` module needed): each got its own backend module (`backend/src/corporate`, `backend/src/custom-services`, `backend/src/marketplace` catalog controller, `backend/src/security`) and its frontend `*-mock.service.ts` was rewritten to call the real API while keeping the exact same exported shapes/signatures, so none of the module's screens needed to change. See `doc/ROADMAP.md` Fase 3 for the per-module field/entity breakdown.
  `plataforma-integracoes` (all tabs except Monitoramento/Configurações, which were already real, plus a new Push/FCM tab — Matriz's own Firebase project, independent of each franchise's own in `central-notificacoes`), `central-despacho` (`backend/src/dispatch` — métodos/raio/exceções/regras por categoria/modelos operacionais, Matriz can act on behalf of a franchise via `?tenantId=`), `cercas-geograficas` (`backend/src/geofences` — geofencing polygon/circle drawing was already fully built client-side, just needed the Google Maps key; ownership enforced server-side: a franchise can't edit another franchise's fence nor a network-wide one) and `mapa-calor` (`GET /corridas/heatmap`, SQL aggregation over real `corridas` — no fictional sub-regions or category filter since neither exists in real data, "region" is the real franchise) joined the Real bucket later still — see `doc/ROADMAP.md` Fase 3 for the per-module breakdown of each.
  `central-notificacoes` (`backend/src/notification-campaigns` — Modelos/Segmentações/campanhas de envio-agendamento-histórico all real, joining the Configurações/FCM tab that was already real; last admin-panel item of Fase 3, see `doc/ROADMAP.md` for the full breakdown, including the audience-resolution and scheduler design) also joined the Real bucket.
- **Misto** (core CRUD is real, advanced tabs still use a local `*-mock.service.ts`): `motoristas` and `passageiros` (Avaliações now real via `/ratings`, target=DRIVER/PASSENGER — the rest of both modules' advanced tabs stay mock), `veiculos`, `corridas-tempo-real`, `financeiro`, `pagamentos`, `cupons` (also hosts the real Marketing & Promoções screens — `backend/src/marketing` — since there's no separate `marketing-promocoes` frontend folder), `juridico-contratos` (only the "Contratos" sub-tela is real, via `backend/src/contracts` extended to fit — Licenças/Autorizações/Assinaturas/Documentos Jurídicos/Procurações/Termos e Políticas have no backend equivalent and stay mock), `central-atendimento`, `central-comunicacao`, `central-suporte`, `central-operacional-live`, `dashboard-corporativo`, `controladoria`, `ia-insights`, `analytics` (Dashboard Executivo/Operacional/Motoristas/Passageiros/Franquias/Comparativos and the new **IA Operacional** tab are real via `backend/src/analytics` + `GET /ai/insights` — this contradicted an earlier version of this doc that called `analytics` fully mock, code is authoritative; Corporativo/Marketing/Marketplace/Serviços Personalizados/Segurança/Geográfico/Construtor de Dashboards/Exportações/Auditoria still have no equivalent here and stay mock), `recursos-humanos` (`backend/src/hr` — Departamentos/Funções e Cargos/Funcionários/Organograma/Permissões/Controle de Acessos all real, including real `User` provisioning when a funcionário gets "Acesso ao Sistema" — see `doc/ROADMAP.md` Fase 3 for the role-mapping security decision; only "Configurações" (password/2FA/session policies) stays local, since there's no per-tenant enforcement infrastructure for those yet), `contabilidade` (`backend/src/accounting` — the last 100%-mock module, closed out in the same pass as RH; Escritórios Contábeis/Usuários Contábeis/Documentos Contábeis/Obrigações Fiscais/Folha de Pagamento/Relatórios/Auditoria all real, only "Configurações" stays local for the same reason as RH. Key product decision: an `AccountingFirm` is **not** multi-tenant — no `franquiasVinculadas` array; a firm serving several franchises gets one independent row per `tenantId`, each with its own `possuiAcesso`/login, exactly like every other tenant-scoped entity — the user explicitly rejected the shared-array design mid-build. Login provisioning mirrors RH exactly (`possuiAcesso` → real `User` via `UsersService.create()`, `CONTADOR`/`ANALISTA_CONTABIL`/`AUXILIAR_CONTABIL` are extra Contabilidade-only "Perfil de Acesso" options mapped to `TENANT_ADMIN`/`MANAGER`, bloquear/desbloquear/resetar-senha/reenviar-credenciais all wired). `PayrollEntry` (Folha de Pagamento) is a new entity added specifically because the user rejected a read-only employee list — it's a full CRUD form (salário base, descontos INSS/IRRF/outros, benefícios vale-transporte/refeição/outros, `valorLiquido` computed server-side) keyed by `funcionarioId` against the real `HrEmployee` table (cross-module `TypeOrmModule.forFeature` on the same entity, no `HrService` injection needed for the read-only name lookup). `AccountingUser` (Usuários Contábeis, the firm's own staff) deliberately has no login of its own — only the firm itself authenticates.

**`servicos-personalizados` was rebuilt on 2026-12-20 as a deliberately simple module** — don't reintroduce the old 12-screen model (templates, compatibilidades, elegibilidade, regras operacionais, áreas geográficas, distribuição manual). Price is always **fixed R$** (`config = { precificacao: { tipo: 'FIXO', valor } }`, built server-side from DTO `valor`); the franchise creates it and it shows up in both apps automatically. Revenue split **always follows the driver's billing modality** via `BillingPlansService.resolveSplitHerdadoServico` (Comissão/Híbrido → plan % to the franchise, Mensalista/Diarista → 100% driver, Matriz never) — there is no per-service split anymore (migrations `1700000299000`/`1700000299100`). Creating or reactivating a service pushes `SERVICO_PERSONALIZADO` to the franchise's drivers who don't offer it yet; the driver app's "Meus serviços" screen (`GET /motoristas/me/servicos-personalizados/disponiveis`, `PUT /motoristas/me/servicos-personalizados`) is where they opt in. Panel = two tabs: **Dashboard** first (`GET /custom-services/dashboard?de&ate`, metrics from `settlement_outbox.payload.splitsServicosPersonalizados`, never the legacy `utilizacao`/`receita` columns; franchise ranking only in the Matriz network view) and **Serviços**. Local demo data: `backend/scripts/dev/servicos-dashboard-demo.sql` (+ `-limpar.sql`), dev only.

All 31 modules now have at least Misto-level backend wiring — the "Mock/protótipo" bucket that used to be here is empty as of this pass.

**`gestao-operacional`** (32nd module, added later — "Gestão Operacional" in the sidebar, own item, not nested under Financeiro) is **Real**. It answers a different question than the Payment Routing Engine (`payment-providers` — "how does money come in?"): "how is money that's already been received distributed — who gets it, how much, when, how?". Explicitly does **not** replace Financeiro/Pagamentos/Franquias — it complements them, reusing `backend/src/wallets` (extended, not rebuilt) and `backend/src/billing-plans` (extended) rather than duplicating their tables. Four backend modules are new: `backend/src/withdrawals` (Saques — real 6-status workflow SOLICITADO→EM_ANALISE→APROVADO→PROCESSANDO→PAGO/REJEITADO, `WithdrawalRequest` entity, blocks the requested amount on the wallet at request time via `balance`→`balanceBlocked`, only actually debits on PAGO), `backend/src/operational-rules` (Regras Operacionais — the module's "heart": `OperationalRule` entity with cascading scope tenant→categoria→cidade→global-Matriz-default, covers modelo de operação, percentuais motorista/franquia/matriz — validated server-side to sum to 100% — modo/limites de saque, valor mínimo de aprovação, timing de repasse, and 4 bloqueio-automático flags), `backend/src/liquidacao` (Liquidação — live SQL fechamento report per diário/semanal/mensal, no persisted snapshot, same philosophy as `dashboard-corporativo`'s live aggregation; export is client-side via the existing `financeiro/components/shared.tsx` CSV/Excel/PDF helpers, no new backend export code), `backend/src/operational-dashboard` (13 indicators + 5 daily series over the last 30 days, tenant-scoped; cidade/categoria filters from the original spec were **not** implemented — no such columns exist on `payments`/`wallets`/`corridas` to filter by, and the module deliberately doesn't fake a filter that wouldn't filter anything). `WalletsService` gained `ajustarSaldo`/`bloquearSaldo`/`liberarSaldo` (audited via `AuditLogsService`) and `resumoCarteiraMotorista`/`resumoFranquia`/`resumoMatriz`. `BillingPlansService` gained `DiariaStatus.ATRASADA` (computed lazily on read, no cron) and `SubscriptionStatus.INADIMPLENTE` + `renovarAssinatura`/`cancelarAssinatura`. **Real bug found and fixed in the process**: `wallet_transactions_type_enum` in Postgres had drifted from the `TransactionType` TypeScript enum since `1700000002000-CreateFinancialTables` — the DB only had `CREDITO/DEBITO/SAQUE/REEMBOLSO/TAXA/BONUS/AJUSTE`, missing `ESTORNO/COMISSAO/ROYALTY` that the entity always declared; any code path writing/filtering those three values (including this module's `resumoFranquia`/`resumoMatriz`/`series`) failed with a Postgres enum error — fixed via `1700000046000-FixWalletTransactionsTypeEnumDrift` (`ALTER TYPE ... ADD VALUE`, additive only, the 4 legacy values stay in the type unused). Verified live end-to-end in the running app (not just unit tests): logged into the real Painel Master, clicked through all 9 subpages, saved a real Repasse rule and confirmed it round-tripped, saw real R$6.000 mensalidade data on the Carteira Matriz card. Auditoria Operacional currently covers `withdrawal_requests` and `wallets`/`wallet_transactions` resources only — `operational_rules` changes aren't audit-logged yet (would require threading the requesting user through `OperationalRulesController`→`Service`, deferred to keep this pass's test suite from needing a signature-breaking rewrite). Sidebar entry is intentionally **not** gated by `podeVer({ moduleId })` — same reasoning as Dashboard Corporativo: this is infrastructure both Matriz and every franchise need, not an optional wizard-toggleable feature; real access control is the backend `@Roles()` guards on every new controller.

Several backend modules are fully implemented and migrated but still have **no (or only a partial) frontend consumer**: `master` (tenants/franchises/white-labels/financial CRUD now consumed by `franquias`; dashboard/financial-global endpoints still unused by `dashboard-corporativo`/`financeiro`), `pricing-rules` (single active base-fare formula per tenant — not consumed anywhere; not the same thing as `dynamic-fares`, see above), `branding`, `lgpd`, `siem`, `i18n`. `ai` used to be in this bucket too — `GET /ai/insights` (real-data recommendations, rule-based not an LLM) is now consumed by `analytics/pages/ia`; `POST /ai/risk/assess`, `POST /ai/pricing/multiplier` and `GET /ai/logs` still have no frontend consumer. `audit-logs` had a service+entity but **no controller** — a thin `AuditLogsController` (`GET /audit-logs?tenantId=`) was added to expose the existing `findAll` and is now consumed by the `franquias` Detalhes auditoria tab. `contracts` and `ratings` used to be in this bucket too — now consumed by `juridico-contratos`/Contratos and `motoristas`+`passageiros`/Avaliações respectively. Prefer wiring/exposing what already exists before writing new backend code for an equivalent feature — see `doc/ROADMAP.md` Fase 2 vs Fase 3.

The Google Maps integration is the one exception inside `plataforma-integracoes`: the global-key form (`modules/plataforma-integracoes/pages/google-maps`) is fully real — it reads/writes `GOOGLE_MAPS_API_KEY` via `settingsService` → `GET/PUT /settings` (tenant-scoped `settings` table, already migrated), and every map-rendering page across the app reads that same key. No backend work is needed to use it — just start the stack and paste the key in that screen.

For the full phased plan (reconciliation → wiring existing backend → new backend modules → mobile), see **`doc/ROADMAP.md`**.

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
npm run dev                # site (5174, opens in browser) + painel (5173) — scripts/dev.mjs
npm run dev:painel         # painel only (Vite, port 5173)
npm run dev:site           # site only (port 5174)
npm run build              # TypeScript compile + Vite bundle → dist/
npm run preview            # preview the production build
```

### Full stack via Docker
```bash
docker compose up -d --build   # postgres + redis + backend + frontend (:3000) + site (:8080, entry point)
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

### Governança Matriz × Franqueado (regra oficial)

> **A Matriz controla a plataforma e governa a rede; o Franqueado administra o negócio local.** A Matriz pode acessar e configurar uma franquia quando sua autoridade administrativa permitir, mas **as decisões comerciais da unidade — preços, tarifas, tarifa dinâmica, promoções, cupons, cashback — pertencem ao Franqueado.**

Três camadas independentes de controle, nunca misturadas:

1. **Módulo** — `Tenant.enabledModules[id].habilitado`: "a franquia possui esse recurso?". A Matriz define (wizard de franquia / `Detalhes` aba Módulos); enforce no `ModuleAccessGuard` (backend) e na Sidebar (`useVisibilidadeModulos`). Módulo liberado ≠ configuração pronta.
2. **Autoridade / escopo de tenant** — quem configura, e para qual tenant. Padrão em todo controller de configuração de franquia: **papéis Matriz** (`MASTER_ROLES` / `ADMIN_ROLES`) escolhem o tenant alvo via `?tenantId=` / `:tenantId` (ou omitem → escopo de rede); **papéis franquia** (`TENANT_ADMIN` / `MANAGER` / `FRANCHISEE`) são **sempre travados no `user.tenantId` do JWT** — o tenant do corpo/query é ignorado. Implementado como `resolveScope(user, tenantIdParam)` / `assertTenantAccess(resourceTenantId, user)` / `assertPortalAccess` (dispatch, dynamic-fares, pricing-rules, payment-providers, notification-campaigns, geofences, marketing, custom-services, service-categories, franchisees). Um `@Roles()` de escrita **nunca** lista `TENANT_ADMIN` sem também listar `MASTER_ADMIN` (a Matriz sempre pode o que o Franqueado pode).
3. **Permissão de usuário** — `User.permissoes[id].itens[...]`: RBAC por usuário (Usuários / Cargos / RH). Separado de tudo acima.

**Preços/tarifas são per-tenant e do Franqueado.** `pricing-rules` (`RN-MON-002` — "cada tenant configura sua própria estratégia"; `calculateFare` retorna `null` sem regra, nunca um default de rede), `service-categories` (baseFare/pricePerKm/minimumFare por categoria por tenant), `dynamic-fares`, `marketing` (cupons/cashback/campanhas). **Não existe** — e **não deve ser criada sem decisão explícita de produto** — centralização comercial de preços: nada de `tenant_policy_limits`, tabela central de tarifas, preço mínimo/máximo da Matriz ou faixa de tarifa obrigatória. Ciclo de vida da franquia: `PENDENTE` (cadastrada, painel acessível, franquia configura a própria operação — categorias/tarifas **não** entram no onboarding Master) → `EM_ANALISE` (`POST /franchisees/:id/request-homologation`) → `ATIVO` (`activate()` — Matriz homologa; checklist `getActivationReadiness`: cidade + estado + ≥1 categoria ativa; **nunca** exige que a Matriz tenha definido preço). Só em `ATIVO` a cidade entra em `GET /public/franchise-locations` e aparece no app.

### RBAC (Roles)
Defined in `backend/src/roles/roles.enum.ts`:
- `MASTER_ADMIN`, `SUPER_ADMIN` — global platform control
- `FINANCIAL_ADMIN`, `SUPPORT_ADMIN`, `AUDITOR_ADMIN` — master-level functional roles
- `TENANT_ADMIN`, `MANAGER` — per-tenant administration
- `FRANCHISEE` — franchise portal access
- `DRIVER`, `PASSENGER` — end-user roles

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
PostgreSQL via TypeORM. `synchronize: false` — all schema changes go through migration files in `backend/src/database/migrations/`. Config at `backend/src/database/typeorm.config.ts`. **`backend/src/database/seeds/run-seeds.ts` reuses this same config** — it does not, and must never again, open its own `synchronize: true` DataSource (that's what silently drifted the schema away from the entities for a long time; see `doc/ROADMAP.md` "Saneamento do backend"). Always run `npm run migration:run` before `npm run seed`.

As of 2026-07-23 the full schema was reconciled against every entity (0 divergences confirmed by an entity ↔ `information_schema.columns` scan) and the whole backend passes clean: `tsc`, `nest build`, all 22 test suites (282 tests), every GET route hit live, and a full controller route-order audit. If you add or rename a `@Column` on an entity, write the matching migration in the same change — don't rely on `synchronize` locally, since the actual runtime here never uses it.
