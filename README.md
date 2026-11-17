# TechDriver

Plataforma SaaS **multi-tenant** de mobilidade urbana. Um único código atende
operações próprias, **franquias** e parceiros **White Label**: cada cidade/operação
é um *tenant* com dados isolados, e a Matriz governa a rede enquanto cada
franqueado administra o próprio negócio (preços, tarifas, promoções).

| | |
|---|---|
| **Backend** | NestJS 11 · TypeORM · PostgreSQL 16 · Redis 7 · BullMQ · Socket.IO |
| **Painel (Matriz e franquias)** | React 19 · Vite 6 · Tailwind · shadcn/ui |
| **Site institucional** | React 19 · Vite 6 · Framer Motion — conteúdo 100% editável pelo Painel |
| **App (passageiro + motorista)** | Expo SDK 54 / React Native · EAS Build |
| **Operação** | Docker Compose · Caddy (TLS) · PgBouncer · réplica de leitura · Prometheus/Grafana/Loki · backup com PITR + offsite cifrado |

## Telas

### Site institucional (porta de entrada)

O site público é a entrada do sistema: o botão **Área do Cliente** leva ao login do
painel. Textos, imagens, menu, rodapé, SEO e redes sociais são editados no Painel
Master (módulo **Site Institucional**), sem mexer em código; os formulários chegam
como leads no painel.

<p align="center">
  <img src="docs/screenshots/site-inicio.jpg" alt="Site — página inicial" width="100%" />
</p>
<p align="center">
  <img src="docs/screenshots/site-modelos-de-negocio.jpg" alt="Site — modelos de negócio" width="49%" />
  <img src="docs/screenshots/site-franquias.jpg" alt="Site — página de franquias" width="49%" />
</p>
<p align="center">
  <img src="docs/screenshots/site-motorista.jpg" alt="Site — página do motorista" width="49%" />
</p>

### Painel Master (Matriz e franquias)

<p align="center">
  <img src="docs/screenshots/painel-dashboard-corporativo.jpg" alt="Painel — Dashboard Corporativo" width="100%" />
</p>
<p align="center">
  <img src="frontend/assets/login-light.webp" alt="Painel TechDriver — login, tema claro" width="49%" />
  <img src="frontend/assets/login-dark.webp" alt="Painel TechDriver — login, tema escuro" width="49%" />
</p>

### App mobile (passageiro + motorista)

| Abertura | Localização | Perfil | Pagamento |
|:---:|:---:|:---:|:---:|
| <img src="mobile/src/assets/themes/dark/Tela-Abertura-Dark.png" alt="Tela de abertura" width="200" /> | <img src="mobile/src/assets/themes/dark/Tela-Localiza%C3%A7%C3%A3o-Dark.png" alt="Tela de localização" width="200" /> | <img src="mobile/src/assets/themes/dark/Tela-Perfil-Dark.png" alt="Tela de perfil" width="200" /> | <img src="mobile/src/assets/themes/dark/Tela%20-Pagamento-Dark.png" alt="Tela de pagamento" width="200" /> |

#### Temas White Label

| Escuro | Claro | Dourado |
|:---:|:---:|:---:|
| <img src="mobile/src/assets/themes/dark/Tela-Come%C3%A7ar-Dark.png" alt="Tema Escuro" width="200" /> | <img src="mobile/src/assets/themes/light/Tela-Come%C3%A7ar%20-Light.png" alt="Tema Claro" width="200" /> | <img src="mobile/src/assets/themes/gold/Tela-Come%C3%A7ar-Gold.png" alt="Tema Dourado" width="200" /> |

## Arquitetura

```mermaid
flowchart LR
    subgraph Clientes
        APP[App Expo<br/>passageiro · motorista]
        WEB[Painel React<br/>Matriz · franquias]
        SITE[Site institucional<br/>porta de entrada]
    end
    APP -- HTTPS + cert pinning --> CADDY
    WEB -- HTTPS --> CADDY
    SITE -- "HTTPS (só /api/v1/public)" --> CADDY
    CADDY[Caddy<br/>TLS automático] --> NGINX[nginx<br/>SPA + proxy /api /socket.io]
    NGINX --> API1[Backend NestJS<br/>réplica 1]
    NGINX --> API2[Backend NestJS<br/>réplica N]
    API1 & API2 -- papel techdriver_app --> PGB[PgBouncer] --> PG[(PostgreSQL<br/>primário)]
    PG -- streaming --> RPL[(Réplica<br/>de leitura)]
    API1 & API2 -. leituras pesadas .-> RPL
    API1 & API2 <--> REDIS[(Redis<br/>filas BullMQ · Socket.IO adapter<br/>lockout de login · cache)]
    PG -- WAL --> BK[Container de backup<br/>base + WAL + dump]
    BK -- rclone crypt --> S3[(Bucket offsite<br/>S3/R2)]
    API1 & API2 --> PROM[Prometheus · Loki · Grafana<br/>Alertmanager]
```

Decisões estruturais e o porquê de cada uma: **[ARCHITECTURE.md](ARCHITECTURE.md)** e
os registros de decisão em **[docs/adr/](docs/adr/README.md)**.

## Estrutura do repositório

```
backend/            API NestJS (porta 3001) — src/<domínio>/{module,controller,service,entities,dto}
  src/database/     config TypeORM + migrations (única forma de mudar o schema)
  scripts/audit/    harnesses de auditoria contra Postgres/API reais (travados contra produção)
frontend/           Painel React (rotas em src/routes/index.tsx, módulos em src/modules/)
site/               Site institucional (Vite + React próprio); conteúdo vem do Painel via API pública
mobile/             App Expo (android/ nativo commitado — ver mobile/docs/BUILD_PRODUCAO.md)
docker/             Caddyfile, Postgres (WAL/PITR), Prometheus/Alertmanager/Grafana/Loki
scripts/backup/     td-backup.sh · td-offsite.sh · td-pitr-restore.sh · td-retention.sh
scripts/secrets/    td-secrets.mjs — segredos de produção (gerar, rotacionar, backup cifrado, Vault)
infra/vps/          provision.sh — VPS do zero em 1 comando
doc/                especificação de produto (PRD, regras de negócio, permissões…)
docs/               auditorias (docs/audits/) e ADRs (docs/adr/)
```

## Rodar localmente

Pré-requisitos: Docker Desktop, Node 20+.

```bash
cp backend/.env.example backend/.env          # defaults funcionam com o compose
cp .env.production.example .env               # e preencha POSTGRES_PASSWORD, REDIS_PASSWORD…
docker compose up -d --build                  # postgres + redis + backend + frontend + site
cd backend && npm ci && npm run migration:run && npm run seed
```

- Site: <http://localhost:8080> · Painel: <http://localhost:3000> · API: <http://localhost:3001/api/v1> · Swagger: `/api/docs`
- Desenvolvimento com hot reload: `cd backend && npm run start:dev` e, na raiz, `npm run dev` — sobe o **site** (:5174, abre no navegador) e o **painel** (:5173), ambos com proxy para :3001. Só um deles: `npm run dev:site` / `npm run dev:painel`.
- Stack "de produção" local (2 réplicas, PgBouncer, backup, observabilidade):
  `docker compose -f docker-compose.yml -f docker-compose.gate6.yml up -d`.
- App: `cd mobile && npm ci && npm run start` (ver `mobile/docs/README.md`).

## Testes

```bash
cd backend
npm test                                        # Jest — unitários e de integração de módulo
npx tsc --noEmit && npm run lint && npm run build
cd .. && npm run lint && npm run build          # frontend (lint é gate obrigatório no CI)
```

Além do Jest, cada módulo certificado tem **harness de auditoria** que roda contra
Postgres e API reais (concorrência, IDOR, carga, caos) em `backend/scripts/audit/` —
todos importam `_guard/assert-not-production.cjs` primeiro e **abortam fora de
ambiente local**. Exemplo: `backend/scripts/audit/lgpd-sweep/sweep.ts` (varredura
LGPD de ponta a ponta). Regras de alerta: `promtool test rules docker/observability/alert-rules.test.yml`.

O CI (`.github/workflows/ci.yml`) roda lint, typecheck, testes e build de backend e
frontend em todo push/PR.

## Deploy

| Passo | Como | Documento |
|---|---|---|
| 1. VPS | `ssh root@IP 'bash -s' -- … < infra/vps/provision.sh` (firewall, fail2ban, Docker, usuário deploy, TLS) | [infra/README.md](infra/README.md) |
| 2. Segredos | `node scripts/secrets/td-secrets.mjs init/backup/vault-push` | [doc/SEGREDOS_PRODUCAO.md](doc/SEGREDOS_PRODUCAO.md) |
| 3. Backup offsite | bucket S3/R2 + 8 variáveis no `.env` | [doc/OPERACAO_BACKUP_OFFSITE.md](doc/OPERACAO_BACKUP_OFFSITE.md) |
| 4. Deploy contínuo | push em `main` → `deploy-production.yml`: backup pré-deploy → migrations → verificação da trilha de auditoria → rolling update → checagem do backup | `.github/workflows/` |
| 5. App | `npm run pins:aplicar` → `eas build --profile production` | [mobile/docs/BUILD_PRODUCAO.md](mobile/docs/BUILD_PRODUCAO.md) |

## Segurança

Política de divulgação e histórico de auditorias: **[SECURITY.md](SECURITY.md)**.
Para contribuir: **[CONTRIBUTING.md](CONTRIBUTING.md)**. Mudanças: **[CHANGELOG.md](CHANGELOG.md)**.

## Licença

Proprietário — todos os direitos reservados.
