# 🏗 ARQUITETURA.md

# Arquitetura do Sistema TechDriver

Versão: 2.0

Status: Implementado (em desenvolvimento contínuo)

---

# Visão Geral

O TechDriver foi projetado como uma plataforma SaaS Multi-Tenant de mobilidade urbana, preparada para operar simultaneamente através de:

* Unidades Próprias
* Franquias
* Operações White Label

A arquitetura deve permitir crescimento horizontal, alta disponibilidade, isolamento de dados e facilidade de manutenção.

---

# Objetivos Arquiteturais

* Escalabilidade
* Segurança
* Alta disponibilidade
* Multi-Tenant nativo
* Baixo acoplamento
* Facilidade de manutenção
* Expansão nacional e internacional

---

# Arquitetura Geral

A plataforma será composta por:

```text
Site Institucional
        │
        ▼
API Gateway
        │
        ▼
Backend Central
        │
 ┌──────┼──────┐
 ▼      ▼      ▼
App   Painéis  Integrações
```

Todos os componentes consomem a mesma API central.

---

# Componentes da Plataforma

## Site Institucional

Responsável por:

* Apresentação da plataforma
* Captação de motoristas
* Captação de franqueados
* Captação de White Labels
* Marketing

---

## Aplicativo Unificado

Aplicativo único para:

* Passageiros
* Motoristas

Disponível para:

* Android
* iOS

---

## Painel Administrativo Local

Utilizado por:

* Operações próprias
* Franquias
* White Labels

---

## Painel Master

Utilizado pela TechDriver Holding.

Controle global da plataforma.

---

# Arquitetura Multi-Tenant

Modelo:

```text
TechDriver
│
├── Tenant 001
├── Tenant 002
├── Tenant 003
├── Tenant 004
└── Tenant N
```

Cada Tenant representa uma operação.

---

# Tipos de Tenant

## Operação Própria

Administrada pela TechDriver.

---

## Franquia

Administrada por franqueados.

---

## White Label

Administrada por parceiros.

---

# Isolamento de Dados

Cada Tenant deve possuir:

* Usuários próprios
* Motoristas próprios
* Corridas próprias
* Financeiro próprio
* Configurações próprias

Nenhum Tenant poderá acessar dados de outro Tenant.

---

# Estratégia de Banco de Dados

Modelo recomendado:

## Banco Compartilhado

Com coluna:

```sql
tenant_id
```

em todas as tabelas operacionais.

Exemplo:

```sql
users
rides
drivers
passengers
payments
wallets
```

---

# Benefícios

* Menor custo
* Menor complexidade
* Escalabilidade adequada
* Fácil manutenção

---

# API Central

Todos os sistemas devem consumir a mesma API.

Responsabilidades:

* Autenticação
* Usuários
* Corridas
* Pagamentos
* Geolocalização
* Notificações

---

# Estrutura da API

```text
/api/v1

/auth
/users
/drivers
/passengers
/rides
/payments
/wallets
/tenants
/cities
/reports
/settings
```

---

# Autenticação

Método:

JWT

Estrutura:

```text
Access Token
Refresh Token
```

---

# Controle de Permissões

RBAC implementado via `RolesGuard` + decorator `@Roles()`.

Perfis:

```text
MASTER_ADMIN     (tenant_id: null — global)
SUPER_ADMIN      (tenant_id: null — global)
FINANCIAL_ADMIN  (tenant_id: null — global)
SUPPORT_ADMIN    (tenant_id: null — global)
AUDITOR_ADMIN    (tenant_id: null — global)
TENANT_ADMIN     (scoped ao tenant)
MANAGER          (scoped ao tenant)
FRANCHISEE       (scoped ao tenant)
DRIVER           (usuário final)
PASSENGER        (usuário final)
```

---

# Tempo Real

Necessário para:

* Localização
* Corridas
* Rastreamento
* Notificações

Tecnologia recomendada:

WebSocket

---

# Geolocalização

Recursos obrigatórios:

* Localização em tempo real
* Rastreamento de corridas
* Navegação
* Cálculo de rotas

---

# Sistema de Filas

Necessário para:

* Notificações
* E-mails
* SMS
* Processamento financeiro

Tecnologia recomendada:

Redis + Queue Workers

---

# Cache

Necessário para:

* Sessões
* Configurações
* Consultas frequentes

Tecnologia recomendada:

Redis

---

# Armazenamento de Arquivos

Arquivos:

* CNH
* Documentos
* Fotos
* Comprovantes

Estratégia:

Object Storage

Estrutura:

```text
/drivers
/passengers
/vehicles
/tenants
```

---

# Sistema de Notificações

Canais:

* Push Notification
* E-mail
* SMS
* WhatsApp (futuro)

---

# Módulo Financeiro

Responsável por:

* Recebimentos
* Repasses
* Comissões
* Assinaturas
* Royalties

---

# Carteira Digital

Cada motorista possuirá:

* Saldo disponível
* Saldo pendente
* Histórico financeiro

---

# Sistema de Corridas

Fluxo:

```text
Solicitação
↓
Procura de motoristas
↓
Aceitação
↓
Deslocamento
↓
Em andamento
↓
Finalização
↓
Pagamento
```

---

# Gestão de Cidades

Toda cidade pertence a uma operação.

Ao cadastrar:

* Franquia
* Operação própria
* White Label

O sistema cria automaticamente:

* Cidade
* Tenant
* Configurações iniciais

---

# White Label

Configurações customizáveis:

* Nome
* Logotipo
* Cores
* Domínio
* Tarifas
* Modelos de monetização

Sem alterar a estrutura principal.

---

# Observabilidade

Logs obrigatórios:

* Login
* Corridas
* Pagamentos
* Alterações administrativas
* Auditorias

---

# Monitoramento

Métricas:

* Usuários online
* Motoristas online
* Corridas ativas
* Tempo de resposta
* Consumo da API

---

# Segurança

Obrigatório:

* HTTPS
* JWT
* Refresh Token
* Criptografia de dados
* Rate Limiting
* LGPD

---

# Backups

Periodicidade:

* Diário
* Semanal
* Mensal

Estratégia:

Automatizada

---

# Escalabilidade

O sistema deverá suportar:

* Milhões de usuários
* Milhares de motoristas simultâneos
* Centenas de operações
* Centenas de cidades

Sem necessidade de reestruturação arquitetural.

---

# Stack Implementada

## Painel Master (frontend/)

* React 19 + Vite 6
* TypeScript
* React Router DOM 6
* Lucide React (ícones)
* Axios (HTTP client)
* Socket.io-client (WebSocket)
* Dev server: porta 5173 (`npm run dev` na raiz)
* Build: `npm run build` → `dist/`

---

## Aplicativo Mobile

Status: planejado — implementação não iniciada (o scaffold anterior em `mobile/` foi removido).

Stack prevista: Expo + React Native, react-native-maps, expo-location, expo-notifications, expo-secure-store, Socket.io-client, Axios.

---

## Backend (backend/)

* Node.js + NestJS 10
* TypeScript 5
* TypeORM 0.3 + PostgreSQL 16
* Passport + JWT (access 15min + refresh 7d)
* speakeasy + qrcode (MFA/TOTP)
* bcryptjs (hash de senhas, cost 12)
* Socket.io + @nestjs/websockets (tempo real)
* firebase-admin (FCM — push notifications)
* ioredis (cache + filas)
* Resend (e-mail transacional)
* @nestjs/swagger (documentação automática)
* helmet + ThrottlerGuard (segurança)
* Porta: 3001

---

## Banco de Dados

* PostgreSQL 16
* Estratégia: banco único com `tenant_id` em todas as tabelas operacionais
* `synchronize: false` em produção — alterações via migrations TypeORM
* Soft delete (`DeleteDateColumn`) em todas as entidades críticas

---

## Cache / Filas

* Redis 7
* Usado via ioredis para sessões, blacklist de tokens e filas de processamento

---

## Tempo Real

* Socket.io (servidor no backend NestJS)
* Frontend conecta via proxy Vite em dev (`/socket.io → localhost:3001`)

---

## Infraestrutura (docker-compose.yml na raiz)

```text
postgres:16-alpine   → porta 5432
redis:7-alpine       → porta 6379
backend (NestJS)     → porta 3001
frontend (nginx)     → porta 3000 (build de produção)
```

Subir tudo: `docker compose up -d --build`

---

# Objetivo Arquitetural Final

Construir uma plataforma robusta, segura, escalável e preparada para expansão nacional e internacional, permitindo que o TechDriver opere simultaneamente unidades próprias, franquias e operações White Label através de uma única infraestrutura tecnológica centralizada.
