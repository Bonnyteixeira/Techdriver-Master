# 🔌 API.md

# Especificação da API Central - TechDriver

Versão: 2.0

Status: Implementado (em expansão)

---

# Visão Geral

A API Central do TechDriver é responsável por toda a comunicação entre:

* Aplicativo Unificado (mobile React Native / Expo)
* Painel Administrativo Master (React + Vite)
* Site Institucional
* Serviços Externos
* Gateway de Pagamento (Asaas)
* Firebase Cloud Messaging (push notifications)

Toda regra de negócio é processada pela API.

---

# Padrões da API

## Arquitetura

REST API — NestJS 10 rodando na porta 3001.

Base URL:

```http
/api/v1
```

---

## Formato de Resposta

JSON — todas as respostas seguem o envelope:

```json
{
  "success": true,
  "message": "Operação realizada com sucesso",
  "data": {}
}
```

---

## Autenticação

JWT via header:

```http
Authorization: Bearer <access_token>
```

Access token expira em 15 min. Refresh token expira em 7 dias.

---

## Controle de Tenant

O `tenant_id` do usuário autenticado é extraído do JWT — nunca enviado pelo cliente. O backend aplica o filtro automaticamente em toda consulta. `MASTER_ADMIN` e `SUPER_ADMIN` operam sem filtro de tenant (acesso global).

---

## Rate Limiting Global

100 requisições por minuto por IP (ThrottlerGuard global). Endpoints críticos possuem limites próprios:

```text
POST /auth/login           → 20 req/min
POST /auth/mfa/validate    →  5 req/min
POST /auth/forgot-password →  3 req/min
POST /auth/reset-password  →  5 req/min
```

---

# Módulo Auth

Base: `/api/v1/auth`

---

## Login

```http
POST /auth/login
Body: { "email": string, "password": string }
```

Retorna `{ access_token, refresh_token, user }` ou `{ mfaRequired: true, tempToken }` se o usuário tiver MFA ativo.

---

## Validar MFA

```http
POST /auth/mfa/validate
Body: { "tempToken": string, "code": string }
```

Troca o `tempToken` temporário pelos tokens definitivos após confirmação TOTP.

---

## Dados do Usuário Logado

```http
GET /auth/me
Authorization: Bearer <token>
```

---

## Refresh Token

```http
POST /auth/refresh
Body: { "refreshToken": string }
```

---

## Logout

```http
POST /auth/logout
Authorization: Bearer <token>
```

---

## Alterar Senha

```http
PATCH /auth/change-password
Body: { "currentPassword": string, "newPassword": string, "confirmPassword": string }
```

---

## Recuperação de Senha

```http
POST /auth/forgot-password
Body: { "email": string }
```

Resposta genérica independente de o e-mail existir (anti-enumeração).

---

## Redefinição de Senha

```http
POST /auth/reset-password
Body: { "token": string, "newPassword": string }
```

---

## MFA — Configuração (controller separado em /auth/mfa)

```http
POST /auth/mfa/setup      → gera QR Code e secret
POST /auth/mfa/enable     → ativa MFA após confirmar código
POST /auth/mfa/disable    → desativa MFA
```

---

# Módulo Usuários

Base: `/api/v1/users`

```http
GET    /users          → listar (requer role administrativa)
GET    /users/:id      → buscar por ID
POST   /users          → criar
PATCH  /users/:id      → atualizar
DELETE /users/:id      → soft delete
```

---

# Módulo Passageiros

Base: `/api/v1/passageiros`

```http
GET    /passageiros          → listar
GET    /passageiros/stats    → indicadores
GET    /passageiros/:id      → buscar por ID
POST   /passageiros          → cadastrar
PATCH  /passageiros/:id      → atualizar
PATCH  /passageiros/:id/activate → ativar
PATCH  /passageiros/:id/block    → bloquear
DELETE /passageiros/:id      → soft delete
```

---

# Módulo Motoristas

Base: `/api/v1/motoristas`

```http
GET    /motoristas              → listar
GET    /motoristas/stats        → indicadores
GET    /motoristas/:id          → buscar por ID
POST   /motoristas              → cadastrar
PATCH  /motoristas/:id          → atualizar
PATCH  /motoristas/:id/approve  → aprovar
PATCH  /motoristas/:id/activate → ativar
PATCH  /motoristas/:id/suspend  → suspender
PATCH  /motoristas/:id/block    → bloquear
POST   /motoristas/:id/status   → alterar status online/offline
POST   /motoristas/:id/documents → enviar documentos
DELETE /motoristas/:id          → soft delete
```

---

# Módulo Veículos

Base: `/api/v1/veiculos`

```http
GET    /veiculos
GET    /veiculos/:id
POST   /veiculos
PATCH  /veiculos/:id
DELETE /veiculos/:id
```

---

# Módulo Corridas

Base: `/api/v1/corridas`

```http
GET    /corridas              → listar
GET    /corridas/stats        → indicadores
GET    /corridas/:id          → buscar por ID
POST   /corridas              → solicitar corrida
PATCH  /corridas/:id          → atualizar dados gerais
PATCH  /corridas/:id/aceitar  → motorista aceita a corrida
PATCH  /corridas/:id/iniciar  → iniciar corrida
PATCH  /corridas/:id/status   → atualizar status intermediário
PATCH  /corridas/:id/finalizar → finalizar corrida
PATCH  /corridas/:id/cancelar  → cancelar corrida
```

Status possíveis da corrida (em ordem de fluxo):

```text
SOLICITADA
BUSCANDO_MOTORISTA
MOTORISTA_ACEITO
MOTORISTA_A_CAMINHO
MOTORISTA_CHEGOU
EM_ANDAMENTO
FINALIZADA
CANCELADA
```

---

# Módulo Rastreamento

Base: `/api/v1/tracking`

```http
POST /tracking/location                → atualizar localização do motorista
GET  /tracking/:rideId                 → localização atual da corrida
GET  /tracking/:rideId/history         → histórico de localizações
GET  /tracking/driver/:driverId/latest → última localização do motorista
GET  /tracking/drivers/online          → todos os motoristas online
GET  /tracking/route/calculate         → calcular rota
```

---

# Módulo Avaliações

Base: `/api/v1/ratings`

```http
POST /ratings          → registrar avaliação
GET  /ratings          → listar avaliações
GET  /ratings/average  → média geral
```

---

# Módulo Carteira Digital

Base: `/api/v1/wallets`

```http
GET  /wallets/balance                    → saldo disponível
GET  /wallets/:walletId/transactions     → extrato de transações
POST /wallets/withdraw                   → solicitar saque
```

---

# Módulo Pagamentos

Base: `/api/v1/payments`

```http
POST /payments           → processar pagamento
GET  /payments           → listar pagamentos
GET  /payments/stats     → indicadores financeiros
GET  /payments/:id       → buscar por ID
POST /payments/:id/refund → estornar pagamento
```

---

# Módulo Cidades

Base: `/api/v1/cities`

```http
GET /cities          → listar cidades ativas
GET /cities/:id      → buscar cidade
```

---

# Módulo Configurações

Base: `/api/v1/settings`

```http
GET   /settings       → configurações do tenant
PATCH /settings/:key  → atualizar configuração
```

---

# Módulo Notificações

Base: `/api/v1/notifications`

```http
GET  /notifications            → listar notificações do usuário
POST /notifications/:id/read   → marcar como lida
POST /notifications/read-all   → marcar todas como lidas
```

---

# Módulo Cupons

Base: `/api/v1/cupons`

```http
GET    /cupons
GET    /cupons/:id
POST   /cupons
PATCH  /cupons/:id
DELETE /cupons/:id
```

---

# Módulo Categorias de Serviço

Base: `/api/v1/service-categories`

```http
GET    /service-categories
GET    /service-categories/:id
POST   /service-categories
PATCH  /service-categories/:id
DELETE /service-categories/:id
```

---

# Módulo Regras de Tarifação

Base: `/api/v1/pricing-rules`

```http
GET    /pricing-rules
GET    /pricing-rules/:id
POST   /pricing-rules
PATCH  /pricing-rules/:id
DELETE /pricing-rules/:id
```

---

# Módulo Planos de Cobrança

Base: `/api/v1/billing-plans`

```http
GET    /billing-plans
GET    /billing-plans/:id
POST   /billing-plans
PATCH  /billing-plans/:id
DELETE /billing-plans/:id
```

---

# Módulo Franqueados

Base: `/api/v1/franchisees`

```http
GET   /franchisees/royalty/:tenantId            → configuração de royalty
PATCH /franchisees/royalty/:tenantId            → atualizar royalty
POST  /franchisees/royalty/:tenantId/calculate  → calcular royalties do período
GET   /franchisees/:tenantId/dashboard          → dashboard da franquia
GET   /franchisees/:tenantId/financial          → financeiro da franquia
GET   /franchisees/:tenantId/royalties          → histórico de royalties
```

---

# Módulo Royalties

Base: `/api/v1/royalties`

```http
GET    /royalties
GET    /royalties/:id
POST   /royalties
PATCH  /royalties/:id
DELETE /royalties/:id
```

---

# Módulo Mensagens Internas

Base: `/api/v1/messaging`

```http
GET    /messaging
GET    /messaging/:id
POST   /messaging
PATCH  /messaging/:id
DELETE /messaging/:id
```

DMs, grupos e suporte à franqueadora entre usuários administrativos.

---

# Módulo Contratos

Base: `/api/v1/contracts`

Tipos: `FRANQUIA`, `WHITE_LABEL`, `PARCERIA`

```http
GET    /contracts
GET    /contracts/:id
POST   /contracts
PATCH  /contracts/:id
DELETE /contracts/:id
```

---

# Módulo Suporte / Help Desk

Base: `/api/v1/support`

```http
GET    /support
GET    /support/:id
POST   /support
PATCH  /support/:id
DELETE /support/:id
```

---

# Módulo Leads / CRM de Expansão

Base: `/api/v1/leads`

```http
GET    /leads
GET    /leads/:id
POST   /leads/contact   → formulário público (sem autenticação)
PATCH  /leads/:id
DELETE /leads/:id
```

---

# Módulo Branding (White Label)

Base: `/api/v1/branding`

```http
GET    /branding
GET    /branding/:id
POST   /branding
PATCH  /branding/:id
DELETE /branding/:id
```

Campos configuráveis: `appName`, `logoUrl`, `iconUrl`, `splashUrl`, `primaryColor`, `secondaryColor`, `accentColor`, `fontFamily`.

---

# Módulo Marketplace

Base: `/api/v1/marketplace/partners`

```http
GET    /marketplace/partners
GET    /marketplace/partners/:id
POST   /marketplace/partners
PATCH  /marketplace/partners/:id
DELETE /marketplace/partners/:id
```

---

# Módulo IA

Base: `/api/v1/ai`

```http
GET    /ai
GET    /ai/:id
POST   /ai
PATCH  /ai/:id
DELETE /ai/:id
```

Score de risco, precificação dinâmica e logs de IA.

---

# Módulo i18n

Base: `/api/v1/i18n`

```http
GET    /i18n
GET    /i18n/:id
POST   /i18n
PATCH  /i18n/:id
DELETE /i18n/:id
```

Locale, moeda e fuso horário por tenant.

---

# Módulo SIEM

Base: `/api/v1/siem`

```http
GET    /siem
GET    /siem/:id
POST   /siem
PATCH  /siem/:id
DELETE /siem/:id
```

Eventos de segurança com exportação em formato CEF.

---

# Módulo Tenants

Base: `/api/v1/tenants`

```http
GET    /tenants
GET    /tenants/:id
POST   /tenants
PATCH  /tenants/:id
DELETE /tenants/:id
```

---

# Módulo Admin (Painel Local)

Base: `/api/v1/admin`

```http
GET /admin/dashboard
GET /admin/drivers
GET /admin/passengers
GET /admin/rides
GET /admin/financial
GET /admin/reports
```

---

# Módulo Master (Painel Global)

Base: `/api/v1/master`

Acesso exclusivo para roles `MASTER_ADMIN` e `SUPER_ADMIN`.

```http
GET /master/dashboard
GET /master/tenants
POST /master/tenants
PUT  /master/tenants/:id
GET /master/franchises
POST /master/franchises
GET /master/whitelabels
POST /master/whitelabels
GET /master/cities
POST /master/cities
GET /master/financial
GET /master/audit
```

---

# Módulo Webhooks

Base: `/api/v1/webhooks`

```http
POST /webhooks          → entrada de webhooks externos (Asaas)
GET  /webhooks
GET  /webhooks/:id
```

---

# Módulo Health

Base: `/api/v1/health`

```http
GET /health   → status da API (PostgreSQL, Redis, memória)
```

---

# WebSocket

Implementado com `socket.io` via `@nestjs/websockets`. Conectar em `ws://host:3001` (ou via proxy Vite `/socket.io`).

## Eventos Motorista

```text
driver.online
driver.offline
driver.location
```

## Eventos Corrida

```text
ride.requested
ride.accepted
ride.started
ride.completed
ride.cancelled
```

## Eventos Passageiro

```text
passenger.notification
```

---

# Segurança da API

* JWT + Refresh Token
* HTTPS obrigatório em produção (TLS 1.3)
* Rate Limiting via ThrottlerGuard global (100 req/min)
* Proteção anti brute-force nos endpoints de login
* Anti-enumeração: `forgot-password` sempre responde com sucesso
* Validação de payload com `class-validator` e `class-transformer`
* Helmet habilitado para headers de segurança
* CORS restrito ao domínio configurado em `FRONTEND_URL`

---

# Regras da API

**API-001** — O `tenant_id` é sempre extraído do JWT, nunca aceito pelo body/query.

**API-002** — Nenhum endpoint retorna dados de outro tenant.

**API-003** — Toda operação financeira gera registro de auditoria em `audit_logs`.

**API-004** — Toda corrida mantém histórico completo e imutável.

**API-005** — Toda alteração administrativa gera log.

**API-006** — Roles `MASTER_ADMIN` e `SUPER_ADMIN` têm `tenantId: null` e operam globalmente.

---

# Objetivo Final

Disponibilizar uma API central robusta, segura, escalável e preparada para suportar centenas de operações simultâneas, mantendo isolamento completo entre franquias, operações próprias e ambientes White Label.
