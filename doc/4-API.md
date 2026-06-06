# 🔌 API.md

# Especificação da API Central - TechDriver

Versão: 1.0

Status: Planejamento

---

# Visão Geral

A API Central do TechDriver será responsável por toda a comunicação entre:

* Aplicativo Unificado
* Painel Administrativo Local
* Painel Master Global
* Site Institucional
* Serviços Externos
* Gateways de Pagamento
* Serviços de Geolocalização

Toda regra de negócio deverá ser processada pela API.

---

# Padrões da API

## Arquitetura

REST API

Versão inicial:

```http
/api/v1
```

---

## Formato de Dados

JSON

Exemplo:

```json
{
  "success": true,
  "message": "Operação realizada com sucesso",
  "data": {}
}
```

---

## Autenticação

JWT

Headers:

```http
Authorization: Bearer TOKEN
```

---

## Controle de Tenant

Toda requisição autenticada deverá identificar:

```json
{
  "tenant_id": "uuid"
}
```

O backend nunca deverá retornar dados de outro tenant.

---

# Módulo Auth

Base:

```http
/api/v1/auth
```

---

## Login

```http
POST /auth/login
```

---

## Logout

```http
POST /auth/logout
```

---

## Refresh Token

```http
POST /auth/refresh
```

---

## Recuperação de Senha

```http
POST /auth/forgot-password
```

---

## Redefinição de Senha

```http
POST /auth/reset-password
```

---

# Módulo Usuários

Base:

```http
/api/v1/users
```

---

## Criar Usuário

```http
POST /users
```

---

## Listar Usuários

```http
GET /users
```

---

## Buscar Usuário

```http
GET /users/:id
```

---

## Atualizar Usuário

```http
PUT /users/:id
```

---

## Excluir Usuário

```http
DELETE /users/:id
```

---

# Módulo Passageiros

Base:

```http
/api/v1/passengers
```

---

## Cadastro

```http
POST /passengers
```

---

## Perfil

```http
GET /passengers/profile
```

---

## Atualização

```http
PUT /passengers/profile
```

---

## Histórico de Corridas

```http
GET /passengers/rides
```

---

# Módulo Motoristas

Base:

```http
/api/v1/drivers
```

---

## Cadastro

```http
POST /drivers
```

---

## Perfil

```http
GET /drivers/profile
```

---

## Atualização

```http
PUT /drivers/profile
```

---

## Alterar Status

```http
POST /drivers/status
```

Status:

```text
ONLINE
OFFLINE
BUSY
```

---

## Envio de Documentos

```http
POST /drivers/documents
```

---

## Veículos

```http
GET /drivers/vehicles
POST /drivers/vehicles
PUT /drivers/vehicles/:id
DELETE /drivers/vehicles/:id
```

---

# Módulo Corridas

Base:

```http
/api/v1/rides
```

---

## Solicitar Corrida

```http
POST /rides
```

---

## Buscar Corrida

```http
GET /rides/:id
```

---

## Cancelar Corrida

```http
POST /rides/:id/cancel
```

---

## Aceitar Corrida

```http
POST /rides/:id/accept
```

---

## Iniciar Corrida

```http
POST /rides/:id/start
```

---

## Finalizar Corrida

```http
POST /rides/:id/finish
```

---

## Histórico

```http
GET /rides/history
```

---

# Módulo Rastreamento

Base:

```http
/api/v1/tracking
```

---

## Atualizar Localização

```http
POST /tracking/location
```

---

## Localização Atual

```http
GET /tracking/:rideId
```

---

# Módulo Avaliações

Base:

```http
/api/v1/ratings
```

---

## Avaliar Corrida

```http
POST /ratings
```

---

## Consultar Avaliações

```http
GET /ratings
```

---

# Módulo Carteira Digital

Base:

```http
/api/v1/wallets
```

---

## Saldo

```http
GET /wallets/balance
```

---

## Extrato

```http
GET /wallets/transactions
```

---

## Solicitar Saque

```http
POST /wallets/withdraw
```

---

# Módulo Pagamentos

Base:

```http
/api/v1/payments
```

---

## Processar Pagamento

```http
POST /payments
```

---

## Consultar Pagamento

```http
GET /payments/:id
```

---

## Estorno

```http
POST /payments/:id/refund
```

---

# Módulo Cidades

Base:

```http
/api/v1/cities
```

---

## Listar Cidades Disponíveis

```http
GET /cities
```

---

## Buscar Cidade

```http
GET /cities/:id
```

---

## Buscar por Estado

```http
GET /cities/state/:uf
```

---

# Módulo Configurações

Base:

```http
/api/v1/settings
```

---

## Configurações do Tenant

```http
GET /settings
PUT /settings
```

---

# Módulo Notificações

Base:

```http
/api/v1/notifications
```

---

## Listar

```http
GET /notifications
```

---

## Marcar como Lida

```http
POST /notifications/:id/read
```

---

# Módulo Painel Administrativo

Base:

```http
/api/v1/admin
```

---

## Dashboard

```http
GET /admin/dashboard
```

---

## Motoristas

```http
GET /admin/drivers
```

---

## Passageiros

```http
GET /admin/passengers
```

---

## Corridas

```http
GET /admin/rides
```

---

## Financeiro

```http
GET /admin/financial
```

---

## Relatórios

```http
GET /admin/reports
```

---

# Módulo Painel Master

Base:

```http
/api/v1/master
```

Acesso exclusivo da TechDriver.

---

## Dashboard Global

```http
GET /master/dashboard
```

---

## Tenants

```http
GET /master/tenants
POST /master/tenants
PUT /master/tenants/:id
```

---

## Franquias

```http
GET /master/franchises
POST /master/franchises
```

---

## White Labels

```http
GET /master/whitelabels
POST /master/whitelabels
```

---

## Cidades

```http
GET /master/cities
POST /master/cities
```

---

## Financeiro Global

```http
GET /master/financial
```

---

## Auditoria

```http
GET /master/audit
```

---

# WebSocket

Canal de comunicação em tempo real.

---

## Eventos Motorista

```text
driver.online
driver.offline
driver.location
```

---

## Eventos Corrida

```text
ride.requested
ride.accepted
ride.started
ride.completed
ride.cancelled
```

---

## Eventos Passageiro

```text
passenger.notification
```

---

# Webhooks

Integrações externas.

---

## Pagamento Aprovado

```http
POST /webhooks/payment-approved
```

---

## Pagamento Recusado

```http
POST /webhooks/payment-failed
```

---

## Saque Processado

```http
POST /webhooks/withdraw-processed
```

---

# Segurança da API

Obrigatório:

* JWT
* Refresh Token
* HTTPS
* Rate Limiting
* Auditoria
* Logs
* Proteção contra ataques de força bruta

---

# Regras da API

API-001

Toda requisição autenticada deve possuir tenant_id válido.

---

API-002

Nenhum endpoint pode retornar dados de outro tenant.

---

API-003

Toda operação financeira deve gerar auditoria.

---

API-004

Toda corrida deve gerar histórico completo.

---

API-005

Toda alteração administrativa deve gerar log.

---

# Objetivo Final

Disponibilizar uma API central robusta, segura, escalável e preparada para suportar centenas de operações simultâneas, mantendo isolamento completo entre franquias, operações próprias e ambientes White Label.
