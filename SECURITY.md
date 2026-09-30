# Política de Segurança

## Como reportar uma vulnerabilidade

**Não abra issue pública.** Use um destes canais privados:

1. **GitHub → aba *Security* → *Report a vulnerability*** (Private Vulnerability Reporting).
2. E-mail **security@techdriver.com.br** — criptografe com PGP se o conteúdo tiver
   dados pessoais ou credenciais.

Inclua: componente/rota, passos para reproduzir, impacto observado e, se possível,
uma prova de conceito mínima. **Não** acesse, altere ou exfiltre dados de outros
usuários além do estritamente necessário para demonstrar o problema.

| Etapa | Prazo |
|---|---|
| Confirmação de recebimento | até 2 dias úteis |
| Triagem e severidade (CVSS 3.1) | até 5 dias úteis |
| Correção — crítica / alta | 7 / 30 dias |
| Correção — média / baixa | 90 dias / próximo ciclo |

Pesquisa feita de boa-fé, dentro destas regras, não será objeto de ação legal
(*safe harbor*). Fora de escopo: ataques de negação de serviço volumétricos,
engenharia social contra a equipe, e relatórios só de *scanner* sem impacto demonstrado.

**Versões suportadas**: apenas a branch `main` (o que está em produção).

## O que já está implementado

Resumo — o porquê de cada item está nos ADRs.

- **Isolamento multi-tenant** fail-closed na aplicação + RLS no Postgres como 2ª camada,
  **em vigor em todas as 152 tabelas com `tenant_id`** (Fase C1: contexto declarado
  para franquia, Matriz, CONTADOR, motorista/passageiro, jobs e rotas públicas; o corte
  do bypass padrão aguarda observação em produção); cerca de RBAC no CI: **886/886 rotas
  sob `RolesGuard` com papel declarado** ([ADR-0001](docs/adr/0001-multi-tenancy-schema-compartilhado.md)).
- **Sessão do painel** só em cookie `HttpOnly` + `Secure` + `SameSite=Strict` — nenhum
  token acessível a JavaScript (ver [Sessão do painel](#sessão-do-painel)).
- **Content-Security-Policy** no Caddy, sem `'unsafe-inline'`/`'unsafe-eval'` em
  `script-src` (ver [CSP](#csp)).
- **Autenticação**: Argon2id com limitador de concorrência; JWT 15 min + refresh 7 d
  com `token_version` (revogação imediata); MFA TOTP obrigatório para papéis da
  Matriz; lockout progressivo por conta ([ADR-0004](docs/adr/0004-senhas-argon2id.md), [ADR-0005](docs/adr/0005-rate-limit-em-camadas.md)).
- **Segredos em repouso**: tokens e códigos só como hash; segredos de terceiros
  cifrados na coluna (AES-GCM, rotação por chave dupla) ([ADR-0003](docs/adr/0003-hash-de-tokens-em-repouso.md)).
- **Banco**: papel de aplicação sem DDL; trilha de auditoria imutável com hash-chain
  verificada a cada deploy ([ADR-0006](docs/adr/0006-auditoria-imutavel-hash-chain.md), [ADR-0011](docs/adr/0011-menor-privilegio-banco.md)).
- **Borda**: TLS automático (Caddy), HSTS, `nosniff`, `X-Frame-Options: DENY`;
  firewall do host bloqueia qualquer porta de container fora 80/443; SSRF com IP fixado.
- **LGPD**: exportação e exclusão dirigidas por mapa único; autoatendimento com
  senha + 2º fator ([ADR-0013](docs/adr/0013-lgpd-mapa-unico.md)).
- **App**: certificate pinning de CA, SecureStore fora do backup do Android ([ADR-0014](docs/adr/0014-pinning-de-ca.md)).
- **Operação**: boot recusa segredos fracos/publicados; backup com PITR e cópia
  offsite cifrada no cliente; scripts de auditoria travados contra produção.

## Sessão do painel

Desde 2026-09-26 o painel não guarda token nenhum no navegador ao alcance de JS:

- O painel manda `X-Auth-Mode: cookie` em toda chamada. Nesse modo, login, MFA,
  troca de senha e refresh gravam os tokens **só** em cookies e os **tiram** do
  corpo da resposta: `td_at` (access, 15 min, `Path=/`) e `td_rt` (refresh, 7 dias,
  `Path=/api/v1/auth`), ambos `HttpOnly; Secure; SameSite=Strict`.
- `SameSite=Strict` e não `Lax`: o painel não tem nenhum fluxo cross-site legítimo
  (não há login federado nem link de e-mail que precise chegar já autenticado — a
  redefinição de senha, `POST /auth/reset-password`, usa um token próprio, não a sessão).
- CSRF: além do `SameSite=Strict`, o cookie só autentica **junto** do cabeçalho
  `X-Auth-Mode` — um formulário ou `<img>` de outro site não consegue enviá-lo.
- `/auth/refresh` lido do cookie nunca devolve token no corpo, com ou sem o
  cabeçalho — senão um XSS chamaria o refresh e leria os tokens novos.
- WebSocket (`/events` e `/chat`): o handshake usa o cookie da mesma origem.
- O app mobile não muda: sem o cabeçalho, tokens no corpo + `Authorization: Bearer`.
- Rotação do refresh de verdade: hash `sha256` do token inteiro (o bcrypt só lia
  72 bytes e aceitava refresh antigo) e `jti` aleatório (dois refresh no mesmo
  segundo eram idênticos).

**O que isso NÃO resolve**: um XSS ativo ainda consegue fazer requisições
autenticadas *enquanto a página está aberta* (o navegador anexa o cookie). O que
ele deixa de conseguir é levar a sessão embora. Contra a execução em si, a camada é
a CSP abaixo.

Provas (2026-09-26): `backend/scripts/audit/sessao-cookie/` (28/28 contra a API real:
atributos dos cookies, CSRF, rotação, reuso de refresh antigo → 401, WebSocket com e
sem cookie, logout, app mobile inalterado) e, no navegador, um `<script>` injetado
numa tela real do painel logado: `document.cookie` vazio, nenhum JWT em
localStorage/sessionStorage/IndexedDB, `/auth/refresh` respondendo 200 com corpo
sem token; WebSocket `/events` e `/chat` conectando antes e depois da rotação e
recusados após o logout.

## CSP

Definida no `docker/Caddyfile` a partir do inventário real do painel (Google Maps,
Google Fonts, tiles de mapa, ViaCEP, Sentry, PDF em iframe `data:`/`blob:`).
`script-src` sem `'unsafe-inline'` e sem `'unsafe-eval'`; `object-src 'none'`,
`frame-ancestors 'none'`, `base-uri`/`form-action 'self'`. `style-src` mantém
`'unsafe-inline'` (estilos inline do React/Leaflet) — CSS injetado não executa código.

**Modo** — variável `TD_CSP_CABECALHO` no `.env` de produção:

| Valor | Efeito |
|---|---|
| `Content-Security-Policy-Report-Only` (padrão) | só observa: nada é bloqueado, cada violação é reportada |
| `Content-Security-Policy` | bloqueia de verdade |

**Relatórios** — `report-uri` + `report-to` apontam para
`POST /api/v1/security/csp-report` (público, 60/min por IP, máx. 32 KB): uma linha de
log `evento: "csp_violation"` (Loki/Grafana) e a métrica
`csp_violations_total{diretiva,modo}` (Prometheus).

### Quando e como apertar

0. **Antes de contar qualquer dia, provar que os relatórios chegam** — "zero
   violações" só significa algo se o caminho de relatório funciona. No Chrome, com
   o painel de produção aberto: DevTools → *Application* → *Reporting API* deve
   listar o endpoint `csp` apontando para `https://<host>/api/v1/security/csp-report`.
   Se o painel não listar o endpoint, o Chrome **não envia nada** (com `report-to`
   presente ele ignora o `report-uri`) — corrigir antes de seguir. Visto no ensaio
   local: sobre `http://` o Chrome descarta o `Reporting-Endpoints` e nenhum
   relatório sai; em HTTPS (produção) o endpoint é aceito.
1. Deploy em *report-only* (estado atual) e **observar por 7 dias corridos** de uso
   real do painel, cobrindo ao menos um fechamento diário e as telas de mapa.
2. Critério para apertar: **zero violações de origem legítima** no período —
   ignorar as que vêm de extensões do navegador (`source-file` `chrome-extension://`,
   `moz-extension://`, `safari-web-extension://`), que a CSP bloqueia sem afetar o painel.
   Consulta: `sum by (diretiva) (increase(csp_violations_total{modo="report"}[7d]))`
   e, para o detalhe, os logs `csp_violation` no Loki.
3. Violação legítima encontrada → incluir a origem no `Caddyfile` (com o motivo no
   comentário do inventário) e **recomeçar a contagem** dos 7 dias.
4. Apertar: `TD_CSP_CABECALHO=Content-Security-Policy` no `.env` e
   `docker compose -f docker-compose.yml -f docker-compose.gate6.yml up -d caddy`.
   Sem mudança de código nem de imagem.
5. Depois de apertar, acompanhar `csp_violations_total{modo="enforce"}` por 48 h.
   Reverter = voltar a variável para `Content-Security-Policy-Report-Only` e o mesmo
   `up -d caddy`.

**Ensaio do modo estrito (2026-09-26)**: a build de produção do painel servida
(`vite preview`, proxy para o backend real) com a política do `Caddyfile` em modo
bloqueante, sessão logada, percorrendo **197 telas** — **0 violações**. `<script>`
inline e `<img onerror>` injetados numa tela real **não executaram**
(`script-src-elem` / `script-src-attr` bloqueados). Numa página com os mesmos dois
vetores escritos no próprio HTML, os dois relatórios chegaram ao backend
(`csp_violation`, `modo: enforce`) pelo `report-uri`. Não provado no navegador: a
entrega via `report-to` — só vale em HTTPS, e a CA interna do Caddy local não é
confiável no Chrome da máquina de teste; por isso o passo 0 acima é obrigatório
em produção. (O Chrome também não reporta violações de script injetado pelo
DevTools Protocol, embora as bloqueie.)

## Histórico de auditorias

Cada gate testou o módulo **contra Postgres e API reais** (concorrência, IDOR/cross-tenant,
fuzzing, carga, caos) além da suíte unitária. Relatórios em `docs/audits/` e
`backend/scripts/audit/`.

| Quando | Escopo | Resultado |
|---|---|---|
| 2026-08 | Revisão de RBAC da plataforma | enum de papéis limpo, *fail-open* eliminado, 100% das rotas com papel |
| 2026-08 | Remediação go-live | 1 crítico, 14 altos, 17 médios corrigidos |
| 2026-08 | Motoristas · Passageiros/Corridas · Veículos · Categorias · Corridas · Central Urbana | 20 · 15 · 14 · — · — · 7 achados corrigidos; aceite de corrida atômico |
| 2026-08 | Financeiro (k6) · Gestão Operacional | 13 achados (9 críticos) · IDOR + WebSocket + restart sob carga |
| 2026-09 | Central de Atendimento | reprovado → remediado → gate final sem ressalvas (race condition, CSV injection) |
| 2026-09 | Pagamentos (Gate 6 + Chaos 7) · Controladoria (Gates 1–6) | chaos físico 9/9 · snapshot linearizável, PITR, menor privilégio, auditoria imutável |
| 2026-09 | Contabilidade / Portal Contábil B2B · Corporativo · Marketplace | papel contador dedicado, grants multi-franquia · faturamento derivado · estoque atômico |
| 2026-09 | Analytics (Gates 10–12.1) | vazamento multi-tenant corrigido; rollups; réplica |
| 2026-09 | Recursos Humanos · IA & Insights | ofensivo 47/47 · 54/54 (vazamento de `/cities` corrigido) |
| 2026-09 | Segurança & Risco (Gate 1.0 + Final) | LGPD cross-tenant e botão de pânico corrigidos; 37/37 |
| 2026-09 | Mapa de Calor · Tarifas Dinâmicas · Cercas · Central de Despacho | aprovados (despacho: configuração passou a valer no motor real; IDOR e mass-assignment fechados) |
| 2026-09 | Central de Comunicação · Central de Suporte | aprovados sem ressalvas (RBAC, buffer WS, lock de mensagem) |
| 2026-09 | Central Operacional Live · Serviços Personalizados | 🟡 aprovados **com ressalvas** (ver riscos abaixo) |
| 2026-09-22 → 24 | Fechamento pré-deploy (identidade, acesso, governança, backup) | MFA reemitível, SSRF por DNS rebinding, token de reset em claro, chaves de IA expostas a franquia, backup não atômico — corrigidos |
| **2026-09-25** | **Fechamento — varredura de regressão** de todo arquivo alterado desde 22/09 (75 commits, 469 arquivos) | ver abaixo |
| **2026-09-30** | **Fechamento para homologação** — regressão de todo arquivo alterado desde 22/09 (124 commits), E2E da corrida com RLS, 500s | ver abaixo |

### Fechamento de 2026-09-30

- **Alto, corrigido**: handlers WebSocket rodavam **sem contexto RLS** (interceptor
  global não alcança gateway no Nest) — achado pelo E2E da corrida com o contador de
  queries sem contexto (0 → 34 numa corrida; depois 0 → 0). Quebraria o tempo real no
  corte do bypass.
- **Alto, corrigido**: `.env.production.example` trazia `DB_RLS_ENFORCED=false` —
  copiado, desligaria o RLS em produção. O validador de deploy agora recusa.
- **Médio, corrigido**: rótulo de métrica com cardinalidade sem teto na rota pública
  de CSP (negação de serviço da observabilidade).
- **Disponibilidade, corrigido**: 10 caminhos com 500 por `undefined`/`null` no `where`
  (TypeORM 1.x); varredura HTTP de todas as rotas × 8 papéis: 16 → 0 respostas 500.
- **Chave FCM exposta a franquias (bug de `GET/PUT /settings`, corrigido em `bc1c66f`)**:
  a chave é de `plataforma-techdriver-d9530`, projeto **diferente** do app
  (`plataforma-techdriver`) e ao qual a conta Google do dono não tem acesso. Os dois
  únicos tokens reais de aparelho respondem `UNREGISTERED` a ela (teste `validate_only`,
  nada entregue) — **nunca entregou push a aparelho do app**; exposição limitada à
  stack local com contas de teste. A chave ainda é **válida** (OAuth emitido) e deve ser
  revogada pelo dono do projeto d9530 — ver riscos abaixo.
- Revisados sem regressão: SQL dinâmico (RLS, LGPD, réplica — só identificadores de
  catálogo e literais validados), 4 rotas novas (login biométrico passa pelo portão de
  MFA; export LGPD com senha + 2º fator), `SECURITY DEFINER` (todas com `search_path`),
  armazenamento no app (segredo biométrico em SecureStore com `requireAuthentication`).

### Fechamento de 2026-09-25

- **Crítico corrigido**: exclusão LGPD deixava **68 colunas de PII** de titulares de
  autocadastro — agora **0**, provado por varredura de todas as colunas texto/jsonb.
- **Endurecido**: `GET /ai/logs` deixou de depender só do `@Roles` para o escopo de tenant.
- **Pego pela cerca de CI**: controller novo sem declaração de papel — corrigido antes do merge.
- Revisados sem regressão: autenticação/MFA/biometria, SSRF (provado no Node 20 contra
  Google/Stripe e contra `127.0.0.1`, `[::1]`, `169.254.169.254`), settings, storage,
  validadores de anexo/imagem, e-mails, carteira/saques, marketplace, ratings,
  cobrança, painel operacional, workflows de CI/CD.
- **Suíte completa, rodada única no commit final**: **228/228 suítes · 3.289/3.289 testes**;
  `tsc` e lint sem erro (backend e frontend); build de produção do frontend e do backend OK.

## Riscos residuais conhecidos

| Risco | Mitigação atual | Próximo passo |
|---|---|---|
| CSP ainda em *report-only* | sessão fora do alcance de JS (cookie `HttpOnly`); escape de saída do React 19; política já ensaiada em modo estrito (197 telas, 0 violações) | observar 7 dias em produção e apertar — ver [CSP](#csp) |
| XSS ativo ainda age **com** a sessão enquanto a página está aberta | não consegue mais levar o token embora; CSP (acima) | CSP estrita |
| RLS: **152/152 tabelas** com policy e todo caminho declara contexto, mas o papel da aplicação ainda tem `app.bypass_rls = on` por padrão | contexto declarado em HTTP, WebSocket, jobs e webhooks; contador `techdriver_rls_queries_sem_contexto_total` + alerta | observar o contador em zero em produção e fazer o corte — [ADR-0001](docs/adr/0001-multi-tenancy-schema-compartilhado.md) |
| Chave FCM de `plataforma-techdriver-d9530` exposta a admins de franquia (stack local) e ainda **válida** | nunca entregou push ao app (projeto errado); acesso a `/settings` corrigido | dono do projeto d9530 revoga a chave; gerar chave nova no projeto do app |
| Cartão cobrado pela estimativa; registro reescrito com o valor final | diferença pequena (tarifa estimada no servidor) | decisão de produto: cobrar/estornar a diferença ou preço fechado |
| Central Operacional Live e Serviços Personalizados com ressalvas de gate | achados críticos corrigidos | fechar as fases pendentes dos gates |
| Segredos antigos no histórico do git | rotacionados e bloqueados no boot por hash | — (reescrita de histórico descartada) |
| Release Android **local** assina com `debug.keystore` | EAS injeta a chave de upload real | nunca publicar artefato gerado localmente |
| Worker do Jest não encerra limpo (vazamento de *teardown* em algum spec) | não afeta resultado | investigar com `--detectOpenHandles` |
