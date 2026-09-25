# Arquitetura do TechDriver

Este documento explica **por que** a plataforma é como é. O detalhe de cada decisão
(contexto, alternativas descartadas, consequências) está nos ADRs em
[`docs/adr/`](docs/adr/README.md); aqui fica o mapa. A especificação de produto
(o que o negócio precisa) está em `doc/`; quando `doc/` e o código divergem,
**o código é a referência** (ver `doc/ROADMAP.md`, Fase 0).

## 1. Forma geral: monólito modular, stateless, horizontal

Um backend NestJS com ~70 módulos de domínio (`backend/src/<domínio>`), rodando em
**N réplicas idênticas** atrás do nginx. Nenhuma réplica guarda estado que importe:

| Estado | Onde vive | Por quê |
|---|---|---|
| Dados | PostgreSQL (primário) | transações, constraints, RLS, trilha imutável |
| Sessão | JWT (15 min) + refresh (7 d) com `token_version` no banco | revogação imediata sem sessão em memória |
| Salas/eventos WebSocket | Redis (`@socket.io/redis-adapter`) | um evento emitido na réplica A chega ao cliente conectado na B |
| Jobs agendados | Redis (BullMQ) | sobrevivem a restart; um job roda em **uma** réplica |
| Lockout de login | Redis (com fallback local) | 5 falhas bloqueiam a conta em todas as réplicas |
| Cotas que precisam ser exatas | Postgres sob `pg_advisory_xact_lock` | o `@Throttle` do Nest é por réplica; cota legal (ex.: export LGPD) não pode ser |

**Por que monólito e não microsserviços**: um time pequeno, um domínio muito
acoplado (corrida ↔ pagamento ↔ carteira ↔ comissão ↔ franquia) e transações que
atravessam esses módulos. Microsserviços trariam consistência eventual onde hoje
há `BEGIN … COMMIT`. A modularidade (módulos Nest com fronteira explícita) deixa a
porta aberta para extrair um serviço quando houver motivo medido.

## 2. Multi-tenancy: schema compartilhado + `tenant_id` + RLS

> Não é *schema-per-tenant*. Ver [ADR-0001](docs/adr/0001-multi-tenancy-schema-compartilhado.md).

Toda tabela operacional tem `tenant_id`. O isolamento tem duas camadas:

1. **Aplicação (principal)** — helpers únicos `resolveTenantScope` /
   `assertTenantAccess`: papéis de franquia são **sempre** travados no `tenantId`
   do JWT (o do corpo/query é ignorado); papéis da Matriz escolhem o tenant alvo.
   Cobertura de RBAC verificada em CI (100% das rotas com `@Roles`), e cada módulo
   passou por teste ofensivo de IDOR/cross-tenant contra a API real.
2. **Banco (rede de segurança)** — Row-Level Security nas tabelas financeiras e de
   auditoria, lendo a GUC `app.current_tenant`. Instalada em modo inerte
   (`bypass_rls` padrão) com corte faseado — ver ADR-0001.

**Por quê**: centenas de cidades × ~170 tabelas em schemas separados multiplicariam
migrations, conexões e consultas de rede (a Matriz precisa de relatórios
consolidados de todas as franquias o tempo todo). Schema compartilhado mantém
**uma** migration, **um** pool, e agregação de rede em SQL simples.

### Governança Matriz × Franqueado

Três camadas independentes, nunca misturadas ([ADR-0002](docs/adr/0002-governanca-tres-camadas.md)):
**módulo** (a franquia tem o recurso? — `Tenant.enabledModules`, `ModuleAccessGuard`),
**autoridade** (quem configura qual tenant — padrão `resolveScope`) e
**permissão de usuário** (`User.permissoes`). Preço/tarifa/promoção pertencem ao
franqueado; não existe tabela central de preços.

## 3. Banco de dados

- **Só migrations** (`synchronize: false`, inclusive nos seeds) — o schema já
  derivou uma vez por causa de um `synchronize: true` escondido ([ADR-0010](docs/adr/0010-migrations-only.md)).
- **Menor privilégio**: a API conecta como `techdriver_app` (DML apenas); DDL só
  com o papel migrator, no deploy ([ADR-0011](docs/adr/0011-menor-privilegio-banco.md)).
- **PgBouncer** entre as réplicas e o primário (pool de transação).
- **Réplica de leitura com pool dedicado** — só leituras pesadas e tolerantes a
  atraso (analytics, mapa de calor) vão para ela, com fallback ao primário se o lag
  passar de `DB_REPLICA_MAX_LAG_S`. Não usamos o `replication` do TypeORM porque ele
  roteia *todo* `find` para a réplica, e leitura-após-escrita de autenticação
  quebrava com lag ([ADR-0009](docs/adr/0009-replica-leitura-pool-dedicado.md)).
- **Trilha de auditoria imutável**: `audit_logs` com hash-chain SHA-256, triggers
  que bloqueiam UPDATE/DELETE/TRUNCATE e função `audit_logs_verify_chain()`
  conferida a cada deploy ([ADR-0006](docs/adr/0006-auditoria-imutavel-hash-chain.md)).
- **Segredos de terceiros cifrados na coluna** (AES-GCM, `ENCRYPTION_KEY` com
  rotação por chave dupla `_PREVIOUS`).

## 4. Filas e jobs (BullMQ sobre Redis)

Nove filas em `backend/src/queue/queue.module.ts`: royalties, campanhas de
notificação, corridas agendadas, rollup de analytics, snapshot de mapa de calor,
**follow-up de despacho**, retenção de mensagens, promoções automáticas e retenção
jurídica. Retenção de histórico limitada (sucesso 24 h/1 000; falha 7 d/500) para
o Redis não crescer sem fim.

**Por quê**: `setTimeout`/cron em processo morre no restart e roda N vezes com N
réplicas. BullMQ dá: agendamento durável, *um* executor por job, retry com backoff
e visibilidade no health check (que só degrada com falha **recente** — incidente
antigo não mascara falha nova) ([ADR-0007](docs/adr/0007-filas-bullmq.md)).

## 5. Motor de despacho

1. Corrida criada → `BUSCANDO_MOTORISTA`, motoristas elegíveis convocados conforme
   a regra do tenant/categoria (método, raio inicial, raio máximo, ondas).
2. Cada corrida agenda **o próprio job** de follow-up (`dispatch-followup`, com
   `delay`), que se reagenda: expande o raio progressivamente, convoca a próxima
   onda e cancela ao expirar. Não é um "tick" global varrendo todas as corridas.
3. **Aceite atômico**: `UPDATE corridas SET status='MOTORISTA_ACEITO', motorista_id=…
   WHERE id=… AND status IN ('SOLICITADA','BUSCANDO_MOTORISTA')`. Dois motoristas
   aceitando no mesmo milissegundo: o banco garante que exatamente um recebe
   `affected = 1`; o outro recebe 400. Sem lock de aplicação, sem janela de corrida.
4. Identidade do motorista **sempre do JWT** (nunca do corpo), validação de
   motorista × veículo × tenant em todo caminho, oferta com prazo de aceite.

Detalhes e alternativas: [ADR-0008](docs/adr/0008-motor-de-despacho.md).

## 6. Tempo real

Socket.IO no backend, com adapter Redis para N réplicas; o nginx faz o upgrade em
`/socket.io/`. Rastreamento de motorista, status da corrida, central operacional e
chat. Buffer de mensagem limitado (64 KB) e autenticação por JWT no handshake.

## 7. Segurança (resumo — detalhes em [SECURITY.md](SECURITY.md))

- Senhas **Argon2id** com limitador de concorrência (é CPU-bound; sem limite, um
  pico de login derruba a API) — [ADR-0004](docs/adr/0004-senhas-argon2id.md).
- **Tokens em repouso sempre como hash** (reset, OTP, refresh, segredo biométrico,
  convites, desafio LGPD) — um dump do banco não entrega credencial pronta
  ([ADR-0003](docs/adr/0003-hash-de-tokens-em-repouso.md)).
- **Rate limit em camadas**: throttler por usuário (não por IP — CGNAT), limites
  por rota sensível, lockout progressivo, cotas exatas no Postgres
  ([ADR-0005](docs/adr/0005-rate-limit-em-camadas.md)).
- MFA TOTP obrigatório para papéis da Matriz; boot em produção **recusa**
  placeholders e segredos já publicados ([ADR-0015](docs/adr/0015-segredos-de-producao.md)).
- LGPD: mapa único de dados pessoais dirige exportação e exclusão
  ([ADR-0013](docs/adr/0013-lgpd-mapa-unico.md)).

## 8. Operação

- **Edge**: Caddy (TLS automático) → nginx (SPA + proxy). Firewall do host bloqueia
  qualquer porta de container que não seja 80/443 (cadeia `DOCKER-USER`).
- **Observabilidade**: métricas Prometheus (`/metrics` com token), logs no Loki,
  painéis Grafana, alertas com regras testadas por `promtool` e destino padrão
  garantido (alert-inbox) mesmo sem Slack configurado.
- **Backup** ([ADR-0012](docs/adr/0012-backup-pitr-offsite.md)): base física +
  dump lógico diários com publicação atômica, WAL contínuo (PITR), restauração de
  verificação semanal, alerta de backup parado, cópia **offsite cifrada no cliente**.
- **Deploy**: backup pré-deploy → migrations como migrator → verificação da cadeia
  de auditoria → rolling update das réplicas → exige backup em dia no fim.

## 9. App móvel

Expo SDK 54 com `android/` nativo commitado (o `expo prebuild` não roda no EAS —
configuração nativa vive nos arquivos nativos). Certificate pinning de **CA**, não
de folha, com pins gerados por script a partir da cadeia real
([ADR-0014](docs/adr/0014-pinning-de-ca.md)).
