# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).
O projeto ainda não tem versões publicadas; as entradas são agrupadas por marco.
Detalhe de cada mudança: `git log` (commits atômicos em Conventional Commits).

## [Não lançado] — Fechamento para homologação (2026-09-30, tarde)

### Adicionado
- **Go-live em 4 comandos** (`scripts/golive/`): provisionar VPS, primeiro deploy,
  backup offsite + ensaio de restauração, pins do app. Runbook em
  `doc/PRIMEIRO_DEPLOY_REAL.md`.
- **Validador do `.env`** (`scripts/golive/validar-env.mjs`, perfis homologação ×
  produção): falha listando cada variável vazia, placeholder, escape de teste, RLS
  desligado ou observabilidade que impediria o boot. Roda no servidor em todo deploy,
  antes do build.
- **E2E da corrida com RLS ligado** (`backend/scripts/audit/e2e-corrida-rls/`): cartão
  → despacho → aceite WS → pings → finalizar → liquidação, com o contador de queries
  sem contexto conferido do início ao fim.

### Corrigido
- **Handlers WebSocket sem contexto RLS**: interceptor global não alcança gateway no
  Nest; o E2E mostrou 34 queries sem contexto numa corrida. Quebraria o tempo real no
  corte do bypass. Teste varre todo `@WebSocketGateway`.
- **7 rotas com 500** (`/tracking/places/*` sem parâmetro, `/branding`,
  `/i18n/locale`, `/ai/logs`, `/corridas/status-operacional`, `/master/dashboard`,
  detalhe de parceiro do marketplace) + 3 achadas por varredura de tipos: TypeORM 1.x
  lança erro com `undefined`/`null` no `where`. Varredura HTTP de todas as rotas: 16 → 0.
- **`.env.production.example` desligava o RLS** (`DB_RLS_ENFORCED=false` sobrescrevia
  o padrão `true` do compose).
- **Rótulo de métrica sem teto** na rota pública de relatório CSP.

### Conhecido / decisão pendente
- Cartão é cobrado pela **estimativa** e o registro de pagamento é sobrescrito com o
  valor **final** sem cobrar/estornar a diferença.
- A chave FCM gravada no ambiente local é de outro projeto Firebase
  (`plataforma-techdriver-d9530`) — push nunca chegou aos aparelhos; trocar pela do
  projeto do app antes de produção.

## [Não lançado] — RLS Fase C: cobertura completa (2026-09-30)

### Adicionado
- **RLS em todas as 152 tabelas com `tenant_id`** (eram 10), em 7 lotes por
  exposição: financeiro/credenciais → dados pessoais → segurança/atendimento →
  operacional → marketing/analytics → configuração → catálogo. Cada lote com prova
  direta no Postgres e regressão HTTP de 9 papéis com RLS ligado × desligado.
- **Contexto declarado para todo caminho**: Matriz (bypass por `SET LOCAL`, não mais
  herdado), CONTADOR (franquias dos grants, calculadas pelo banco), DRIVER/PASSENGER
  (posse do próprio perfil), jobs BullMQ, workers, boot, WebSocket, webhooks e rotas
  públicas.
- **Contador `techdriver_rls_queries_sem_contexto_total`** + alerta
  `RlsQuerySemContexto` — pré-requisito do corte do bypass.

### Corrigido
- `GET/PUT /settings` entregavam à franquia a chave privada Firebase da Matriz
  (`FCM_PRIVATE_KEY`).
- Listagem de corridas resolvia o nome de serviço personalizado de outra franquia.
- Controladoria lia a configuração global direto do repositório (com RLS, o DRE da
  franquia sairia com alíquota 0).
- Login do CONTADOR (conta global) e desempenho das policies (GUC reavaliada linha a
  linha: 327 → 146 ms numa franquia com 100 mil motoristas).

## [Não lançado] — Riscos residuais antes do lançamento (2026-09-26)

### Adicionado
- **RLS Fase B**: o tenant do JWT vale dentro do Postgres para `TENANT_ADMIN`,
  `MANAGER`, `FRANCHISEE` e `ATTENDANT` (`SET LOCAL` na mesma transação — seguro com
  PgBouncer). Interruptor `DB_RLS_ENFORCED`. Fase C pendente — ver ADR-0001.
- **Sessão do painel em cookie** `HttpOnly; Secure; SameSite=Strict` — nenhum token
  acessível a JavaScript; WebSocket autenticado pelo cookie; app mobile inalterado.
- **Content-Security-Policy** no Caddy (report-only por padrão, `TD_CSP_CABECALHO`)
  + `POST /api/v1/security/csp-report` e métrica `csp_violations_total`.

### Corrigido
- Rotação do refresh token não invalidava tokens antigos (bcrypt só lê 72 bytes) e
  dois refresh do mesmo segundo eram idênticos (`jti` aleatório).
- Corpo acima do limite devolvia 500 em vez de 413.
- Rotas públicas do autocadastro de motorista devolviam 500 sem `tenantId` (agora 400).
- Site padrão local do Caddy (`:443` + `tls internal`) nunca completava o handshake.

## Fechamento "Pronta para Produção" (2026-09-25)

### Adicionado
- **LGPD — portabilidade em autoatendimento** (`POST /lgpd/me/export/challenge` → `POST /lgpd/me/export`):
  senha + 2º fator (TOTP ou código por e-mail), desafio de uso único, lockout
  progressivo, cota de 3 exports/24 h no banco, auditoria na mesma transação
  (protocolo, IP, linhas por tabela, SHA-256 do pacote).
- **Mapa único de dados pessoais** (`backend/src/lgpd/lgpd-data-map.ts`, 64 regras) +
  varredura real `backend/scripts/audit/lgpd-sweep` (32 verificações).
- **Backup offsite** `scripts/backup/td-offsite.sh`: rclone para qualquer S3,
  criptografia no cliente obrigatória, retry, `cryptcheck`, `restore-test`,
  métricas e alertas `BackupOffsiteStale`/`BackupOffsiteWalStale`.
- **Segredos de produção** `scripts/secrets/td-secrets.mjs`: gerar, verificar,
  rotacionar, backup AES-256-GCM em ≥ 2 destinos, push/pull Vault/OpenBao.
- **Infraestrutura como código** `infra/vps/provision.sh`: VPS do zero em 1 comando
  (usuário deploy, SSH endurecido, UFW + DOCKER-USER, fail2ban, Docker, TLS).
- **Mobile**: `scripts/pinning/pins.mjs` (pins SPKI de CA a partir da cadeia real),
  `eas.json` com profiles `production`/`production-apk`, hook que bloqueia build de
  produção com pin placeholder, `ios.bundleIdentifier`.
- Documentação: README reescrito, `ARCHITECTURE.md`, `SECURITY.md`,
  `CONTRIBUTING.md`, 16 ADRs em `docs/adr/`, guias de backup offsite, segredos,
  infra e build do app.

### Corrigido
- **LGPD — exclusão incompleta (crítico)**: "Excluir Conta" respondia 201 mas não
  anonimizava perfis de autocadastro (`motoristas.user_id ≠ id`) — 68 colunas de
  PII sobreviviam. Agora 0 (varredura de todas as colunas texto/jsonb).
- LGPD — export engolia erro de SQL e entregava pacote incompleto.
- `GET /ai/logs`: escopo passa por `resolveTenantScope` (não depende só do `@Roles`).
- `Caddyfile` parametrizado por `TD_DOMINIOS`/`TD_TLS` (produção sem edição manual).

## 2026-09-22 a 2026-09-24 — Fechamento pré-deploy

### Segurança
- MFA: `mfa/setup` não reemite segredo com MFA ativo (409); desativar exige senha + TOTP.
- SSRF: IP validado é fixado na conexão (fecha DNS rebinding); IPv6 literal tratado.
- Token de redefinição de senha armazenado como SHA-256.
- Credenciais de IA da Matriz mascaradas para papéis de franquia em `GET /settings`.
- Rate limit em `change-password`, `mfa/setup`, ajustes de carteira e saques.
- Boot em produção recusa placeholders, segredos já publicados e JWT fracos/iguais.
- Trava anti-produção em todos os scripts de auditoria que criam contas.
- Escape de HTML nos e-mails; anexos de suporte validados por assinatura de arquivo;
  CSV/planilhas contábeis neutralizam fórmulas; extensão de arquivo sanitizada no S3.

### Operação
- Backup: full atômico, espera o Postgres, modo `status`, alerta externo quando o
  container para, PITR escolhe o base anterior ao alvo.
- Health do BullMQ só degrada com falha recente.
- Login biométrico na tela de Login (segredo de aparelho em hash).
- Deploy pula SSH com aviso quando os secrets de produção não existem.

## 2026-09 — Gates de certificação por módulo

Central de Atendimento, Pagamentos (chaos físico), Controladoria (snapshot
linearizável, PITR, menor privilégio, auditoria imutável), Contabilidade e
Portal Contábil B2B, Corporativo, Marketplace, Analytics (rollups, réplica),
Recursos Humanos, IA & Insights, Segurança & Risco, Mapa de Calor, Tarifas
Dinâmicas, Cercas Geográficas, Central de Despacho, Central de Comunicação,
Central de Suporte, Central Operacional Live, Serviços Personalizados.
Resultados em [SECURITY.md](SECURITY.md#histórico-de-auditorias).

## 2026-08 — Auditorias de domínio e go-live

Motoristas, Passageiros/Corridas, Veículos, Categorias, Corridas (concorrência
atômica, cupom ponta a ponta), Central Urbana, Financeiro (k6), Gestão
Operacional (novo módulo), revisão de RBAC da plataforma e remediação go-live.

## 2026-06 a 2026-07 — Construção dos módulos e saneamento

31 módulos do painel ligados à API real; reconciliação completa schema ×
entidades (`synchronize` eliminado dos seeds); suíte e rotas validadas.

## 2025-11 a 2025-12 — Início

Estrutura do monorepo (NestJS + React), multi-tenancy por `tenant_id`, RBAC.
