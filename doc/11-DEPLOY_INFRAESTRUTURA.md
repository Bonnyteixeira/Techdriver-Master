# 🚀 11-DEPLOY_INFRAESTRUTURA.md

# Infraestrutura, DevOps e Deploy – TechDriver

Versão: 2.0

Status: Oficial

Documento Classificado: Interno

---

# Visão Geral

A infraestrutura do TechDriver deverá ser projetada para suportar:

* Operações próprias
* Franquias
* White Labels
* Milhões de usuários
* Centenas de cidades
* Alta disponibilidade
* Escalabilidade horizontal

A arquitetura deverá permitir crescimento contínuo sem necessidade de reestruturações profundas.

---

# Objetivos

Garantir:

* Escalabilidade
* Disponibilidade
* Segurança
* Performance
* Observabilidade
* Automação
* Resiliência

---

# Ambientes

A plataforma deverá possuir ambientes isolados.

---

## Desenvolvimento

```text
DEV
```

Objetivo:

* Desenvolvimento
* Testes locais
* Novas funcionalidades

---

## Homologação

```text
STAGING
```

Objetivo:

* Validação
* Testes integrados
* Aprovação

---

## Produção

```text
PRODUCTION
```

Objetivo:

* Operação real

---

# Arquitetura Geral

```text
Internet
    │
    ▼
Cloudflare
    │
    ▼
Load Balancer
    │
    ▼
API Gateway
    │
    ▼
Backend Cluster
    │
 ┌──┼──┬──┐
 ▼  ▼  ▼  ▼
DB Redis Queue Storage
```

---

# Cloud Provider

A arquitetura deverá ser compatível com:

* AWS
* Google Cloud
* Azure
* DigitalOcean
* Vultr

---

# Estratégia Inicial

MVP:

```text
VPS + Docker
```

---

# Estratégia de Escala

Produção avançada:

```text
Kubernetes
```

---

# Containers

Todos os serviços deverão ser containerizados.

---

## Backend

Container dedicado.

---

## Frontend

Container dedicado.

---

## Painel Master

Container dedicado.

---

## Redis

Container dedicado.

---

## Workers

Container dedicado.

---

## WebSocket

Container dedicado.

---

## Monitoramento

Container dedicado.

---

# Docker

Obrigatório para:

* Desenvolvimento
* Testes
* Produção

---

# Docker Compose

Implementado na raiz do projeto (`docker-compose.yml`).

Serviços:

| Serviço | Imagem | Porta |
|---|---|---|
| postgres | postgres:16-alpine | 5432 |
| redis | redis:7-alpine | 6379 |
| backend | ./backend/Dockerfile | 3001 |
| frontend | ./Dockerfile (nginx) | 3000 |

Comandos:

```bash
docker compose up -d --build   # subir tudo
docker compose logs -f         # acompanhar logs
docker compose down            # derrubar
docker compose down -v         # reset total (apaga volumes)
```

Em produção via Docker, o nginx faz proxy reverso de `/api/v1` para o container `backend:3001`.

---

# Kubernetes

Preparar estrutura para futura migração.

---

## Benefícios

* Escalabilidade
* Auto-healing
* Balanceamento
* Atualizações sem downtime

---

# Backend

Tecnologia implementada:

```text
Node.js + NestJS 10 + TypeScript 5
PostgreSQL 16 (TypeORM 0.3)
Redis 7 (ioredis 5)
Socket.io 4
```

Porta padrão: **3001**

---

# Frontend / Painel Master

Tecnologia implementada:

```text
React 19 + Vite 6 + TypeScript
```

Dev: porta 5173 com proxy para o backend (`/api` e `/socket.io`)
Produção: build estático servido por nginx na porta 3000

---

# Aplicativo Mobile

Tecnologia implementada:

```text
Expo SDK 52 + React Native 0.76
Expo Router 4 (file-based)
```

Compatível com:

* Android 10+
* iOS 14+

---

# Banco de Dados

Tecnologia oficial:

```text
PostgreSQL
```

---

# Estratégia Multi-Tenant

Banco compartilhado.

Isolamento através de:

```sql
tenant_id
```

---

# Redis

Responsável por:

* Cache
* Sessões
* Filas
* Rate Limiting

---

# Sistema de Filas

Necessário para:

* Notificações
* E-mails
* Processamentos financeiros
* Auditorias

---

# Armazenamento

Arquivos:

* CNH
* RG
* CRLV
* Logos
* Contratos

Tecnologia:

```text
S3 Compatible Storage
```

---

# CDN

Utilização obrigatória.

---

## Distribuição

* Imagens
* Logos
* Assets
* Arquivos estáticos

---

# API Gateway

Responsável por:

* Autenticação
* Rate Limiting
* Logs
* Roteamento

---

# Load Balancer

Obrigatório.

Distribuição automática de carga.

---

# Escalabilidade Horizontal

Capacidade de expansão:

```text
1 servidor
↓
5 servidores
↓
20 servidores
↓
100 servidores
```

Sem alteração de código.

---

# CI/CD

Pipeline totalmente automatizado.

---

## Fluxo

```text
GitHub
↓
Lint
↓
Testes
↓
Build
↓
Deploy
↓
Monitoramento
```

---

# Estratégia Git

Branches:

```text
main
develop
feature/*
release/*
hotfix/*
```

---

# Deploy Automático

---

## Develop

Deploy automático para STAGING.

---

## Main

Deploy automático para PRODUCTION.

---

# Observabilidade

Toda a plataforma deverá ser monitorada.

---

# Logs

Centralizados.

Registrar:

* API
* Banco
* Corridas
* Pagamentos
* Auditorias

---

# Métricas

Monitorar:

```text
CPU
RAM
Disco
Rede
Banco
Redis
API
WebSocket
```

---

# Ferramentas Recomendadas

```text
Prometheus
Grafana
Loki
```

---

# Alertas

Gerar alertas para:

* Queda da API
* Queda do banco
* Falha de backup
* Uso excessivo de recursos

---

# Monitoramento de Corridas

Tempo real.

Monitorar:

* Corridas ativas
* Motoristas online
* Passageiros ativos

---

# Disponibilidade

Meta inicial:

```text
99,9%
```

---

Meta futura:

```text
99,99%
```

---

# Disaster Recovery

---

## RPO

```text
15 minutos
```

---

## RTO

```text
2 horas
```

---

# Backups

---

## Banco

Diário.

---

## Arquivos

Diário.

---

## Backup Completo

Semanal.

---

## Backup Histórico

Mensal.

---

# Segurança da Infraestrutura

Obrigatório:

* Firewall
* WAF
* HTTPS
* MFA
* VPN Administrativa

---

# Gestão de Segredos

Jamais armazenar credenciais no código.

---

Utilizar:

```text
Secret Manager
Vault
Environment Variables
```

---

# Ambientes Isolados

DEV não acessa STAGING.

STAGING não acessa PROD.

---

# Infraestrutura White Label

Todos os White Labels compartilharão:

* Backend
* Infraestrutura
* Banco

Com isolamento lógico.

---

# Infraestrutura Franquias

Todas as franquias compartilharão:

* Backend
* Banco
* Aplicativos

Com isolamento por tenant.

---

# Capacidade Inicial

Suportar:

```text
10.000 usuários
1.000 motoristas
100 corridas simultâneas
```

---

# Meta de Escala

Suportar:

```text
5.000.000 usuários
500.000 motoristas
100.000 corridas simultâneas
```

---

# Expansão Internacional

Preparar suporte para:

* Multi-idioma
* Multi-moeda
* Multi-fuso horário
* Multi-país

---

# Regras de Negócio

## RN-INF-001

Todo serviço deverá ser containerizado.

---

## RN-INF-002

Todo deploy deverá ser automatizado.

---

## RN-INF-003

Todo backup deverá ser validado periodicamente.

---

## RN-INF-004

Nenhum ambiente poderá compartilhar credenciais.

---

## RN-INF-005

Toda alteração de infraestrutura deverá ser auditada.

---

## RN-INF-006

Toda falha crítica deverá gerar alerta imediato.

---

## RN-INF-007

Nenhum deploy poderá ocorrer sem testes automatizados aprovados.

---

## RN-INF-008

Toda infraestrutura deverá ser preparada para escalabilidade horizontal.

---

# Objetivo Estratégico

Construir uma infraestrutura moderna, segura, escalável e resiliente, capaz de sustentar a expansão nacional e internacional do TechDriver, garantindo alta disponibilidade para passageiros, motoristas, franqueados, White Labels e administradores.
