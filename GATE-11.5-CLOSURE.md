# TechDriver · Analytics · Gate 11.5 · Final Closure & Production Certification

**Data:** 2026-09-03 · **Branch:** `gate6/enterprise-hardening` · **Base:** commit `6050aaa` (Gate 11)
**Bancada de prova:** Docker (PostgreSQL 16 + Redis 7 + backend NestJS) — **PostgreSQL REAL**, não mock. 4 vCPU / 8 GiB.

---

## VEREDITO

> ## 🟡 GATE 11.5 — APROVADO COM RESSALVAS · **CERTIFICAÇÃO PLENA BLOQUEADA**
>
> O motor de rollup (Rollup Engine) em si está **correto, resiliente e provado ao vivo** em
> 10 das 12 fases operacionais. **Não posso emitir `🟢 PRODUCTION CERTIFIED`** porque **2 critérios
> obrigatórios do gate não foram comprovados:**
>
> 1. **`P95 < 500ms` sob concorrência — NÃO ATINGIDO.** Serial (1 req) passa com folga
>    (executivo 131–181ms, financeiro 198ms, rede 271–571ms). A partir de **~3–5 requisições
>    simultâneas** `/analytics/executivo` e `/analytics/financeiro` estouram o SLA; a conc=20
>    chegam a 2–2,5s. **Causa-raiz caracterizada** (abaixo) — **não é o rollup** (a query de
>    rollup roda em 2–82ms e `comparativos`, que é rollup puro, segura o SLA até conc=20).
> 2. **50M corridas / 500 franquias / 20M pagamentos — NÃO POPULADO.** Limite físico da
>    bancada (deletar 4M linhas leva 8 min aqui). O argumento estrutural (rollup = O(dias×tenants),
>    verificado por `EXPLAIN`) é sólido, mas o prompt exige a prova populada.
>
> **Porém:** o Gate 11 tal como commitado (`6050aaa`) estava **MUITO pior** que isso — tinha um
> bug **CRÍTICO** que fazia o Rollup Engine **não materializar NADA** em produção, e **nunca
> havia sido executado** contra Postgres. Tudo isso foi corrigido e provado. Regressão:
> **jest 2257/2257** (187 suites), **0 quebra**.

---

## 1 · O QUE ESTAVA QUEBRADO (e foi corrigido) — código de produção

| # | Sev | Onde | Achado | Correção |
|---|-----|------|--------|----------|
| **G115-01** | 🔴 **CRÍTICO** | `analytics-rollup.service.ts` · `primeiroDia()` | O driver `pg` devolve coluna `date` como **objeto `Date` de JS**. `String(date).slice(0,10)` virava `"Sat Aug 22"`. A comparação **lexicográfica** em `backfill()` (`"Sat Aug 22" <= "2026-09-01"` → `false`) fazia o loop **nunca rodar**. **`POST /rollup/backfill` retornava `200 {dias:0}` e o Rollup Engine inteiro não materializava uma única linha em produção.** Testes unitários não pegaram (mockam o driver, devolvem string ISO). | `SELECT (...)::date::text` → `AAAA-MM-DD` garantido. Idem em `status()` (`MIN/MAX(dia)::text` — o endpoint devolvia data-lixo). |
| **G115-02** | 🟠 ALTO | `analytics-rollup.service.ts` · `backfill()` | Horizonte parava em **D-2**. As corridas de **ONTEM (D-1)** ficavam num limbo: fora do rollup **e** fora de `hojeAoVivo()` (que só lê `created_at >= hoje`) — **sumiam de todos os totais de Analytics** por até 24h, até o 1º cron das 00:30. | Horizonte = **D-1 inclusive**. O cron continua só *refinando* D-1/D-2 (corridas fecham/estornam com atraso). |
| **G115-03** | 🟠 ALTO | migração `1700000130000` · `chk_ard_nao_negativo` | O CHECK exigia `receita_liquida >= 0`. `SUM(platform_fee)` de um dia **pode fechar negativo** (dia de subsídio/promoção pesada, muitos estornos) — é dado real, não corrupção. Um único dia assim **abortava o backfill inteiro** (txn por dia → exceção → job morto). | Removido `receita_liquida >= 0` do CHECK. `receita_bruta` (GMV = SUM amount) continua travado — esse **nunca** é negativo. |
| **G115-04** | 🟠 ALTO | `ai.service.ts` · `getInsights()` + `ai.module.ts` | `/ai/insights` varria `corridas` (4 subqueries **sem recorte de data**) + `SUM(payments)` **inteiro** a cada request. Em escala nacional = full scan garantido de dezenas de milhões de linhas. **Proibido pela Fase 4.** | Histórico via `rollup.somaHistorico()` (só lê `analytics_rollup_diario`) + 1 dia ao vivo (BRIN-indexado). `AiModule` importa `AnalyticsModule`. `EXPLAIN` confirma: **0 Seq Scan** de corridas/payments no caminho. |
| **G115-05** | 🟠 ALTO | `analytics.controller.ts` + `analytics-rollup-scheduler.service.ts` + `.processor.ts` | `POST /rollup/backfill` rodava o backfill **síncrono dentro do request HTTP**. Anos de histórico = minutos-a-horas → **estourava o `headers-timeout` do cliente/proxy** (undici 300s), sem forma de saber se terminou (provado: `UND_ERR_HEADERS_TIMEOUT` a 2,75M corridas / 540 dias). | Endpoint **enfileira um job BullMQ** (`jobId` fixo = dedup, no máx. 1 backfill ativo) e retorna **`202`**. `GET /rollup/status` ganhou `backfillEmAndamento`. Job é **retomável**: `docker kill` do backend no meio → o BullMQ **retoma o job stalled sozinho** (provado na Fase 7). |
| **G115-06** | 🟡 MÉDIO | `analytics.controller.ts` · `rollupBackfill()` | Validava só o **formato** `\d{4}-\d{2}-\d{2}`. `ate=2026-13-99` passava, ia como `$1::date` pro Postgres → **500**. | Validação de data de **calendário real** (round-trip UTC) + `desde <= ate`. |
| **G115-07** | 🟡 MÉDIO | `auth/strategies/jwt.strategy.ts` + `guards/jwt-auth.guard.ts` | Durante um **outage de banco**, o lookup do usuário na revalidação de token dava timeout e o guard mapeava **qualquer** erro para **`401 "Sessão expirada"`** → o cliente **desloga o usuário em massa** num blip de banco; a monitoração vê pico de auth, não de disponibilidade. | Erro de **infra** (não `HttpException`) → **`503 ServiceUnavailable`**. O guard propaga `HttpException` tipada em vez de mascarar como 401. *(Provado na Fase 9: `docker pause` do Postgres agora devolve 503, não 401.)* |
| **G115-08** | 🟡 MÉDIO | `docker-compose.yml` (serviço `postgres`) | Sem `shm_size` — `/dev/shm` padrão de **64 MB**. Workers paralelos do Postgres e `VACUUM (ANALYZE)` das tabelas grandes falhavam: *"could not resize shared memory segment ... No space left on device"*. | `shm_size: 1gb`. |
| **G115-09** | 🔵 BAIXO | `analytics-rollup.service.ts` · `recomputarDia()` | `INSERT` sem `RETURNING` → retorno **sempre `0`**; os logs do cron e o `onProgress` do backfill diziam "0 tenants" em todo dia. | `RETURNING tenant_id` → contagem real. |
| — | infra | `analytics-rollup.service.ts` · `diaOffset()` | `toISOString()` (UTC) causava **off-by-one** entre ~21h e meia-noite (BRT) — o "hoje" do rollup virava "amanhã" do banco. | Data **local** (`getFullYear/Month/Date`), alinhada com a sessão do Postgres (`America/Sao_Paulo`). |

### Harnesses `gate11/` — **nunca haviam rodado**
`_lib.ts`: `generate_series::int` (era `::bigint` → erro `date - bigint`); enum `CARTEIRA` → `CARTEIRA_DIGITAL` (valor real do enum); `valor_motorista` = 70% do total (gerava `platform_fee` **negativo**); `created_at` **monotônico em `g`** (ordem física do heap = ordem temporal, como produção append-only — senão a varredura de 1 dia no recompute vira 7 mil fetches aleatórios e estoura o `statement_timeout` a 4M+ linhas); `preLimparGate()` (resíduo de run interrompido viola `idx_tenants_uma_cidade_uma_franquia`); `limpar()` deixa de apagar usuários por `LIKE 'g11%'` (um harness terminando apagava o usuário de outro em execução — foi a causa de um falso-negativo). `ofensivo.ts`: teste de header-injection agora por **socket cru** (undici recusa CRLF no cliente). Todos os harnesses adaptados ao backfill assíncrono (`backfillEsperar()` = enfileira + poll de `/rollup/status`).

---

## 2 · EVIDÊNCIAS POR FASE (PostgreSQL real)

| Fase | Harness | Resultado |
|------|---------|-----------|
| **1 — Migration** | `migration:run/revert/run` + rerun | ✅ tabela + PK `(tenant_id,dia)` + `idx_ard_dia` + 2 BRIN + 2 CHECK; rollback limpo; rerun = "No migrations are pending". **0 erro.** |
| **2/3 — Backfill + Reconciliação forense** | `gate11/reconciliacao.ts` — pequeno / médio / gigante (250k, 400d) / rede | ✅ **53/53**. Backfill assíncrono conclui a 399 dias em **99s**. Idempotente (2× → rollup `md5` idêntico). Retomada parcial (`desde=D-60`) não corrompe. `Σrollup == COUNT(corridas) == SUM(payments)` **célula a célula → R$ 0,00 / 0 linhas**. Paridade endpoint (rollup+hoje) == recompute ao vivo. |
| **4 — IA Operacional** | `gate115/ia.ts` — vazio / novo (só hoje) / só-canceladas / gigante (200k) | ✅ **23/23**. `/ai/insights` histórico lê **só o rollup** (`EXPLAIN`: 0 Seq Scan). **0 insight falso** (tenant vazio → 0 insights), 0 contraditório, **0 NaN, 0 Infinity**. Reconciliação cruzada gigante ao centavo. |
| **5 — Escala nacional** | `gate11/escala.ts` + `gate115/perf.ts` — 1 franquia 2M + 5×150k = **2,75M corridas**, 540 dias, rollup 3.240 linhas | ⚠️ **PARCIAL** — ver §3. **Serial: ✅** (todos os endpoints p95 100–571ms). **Concorrência ≥ ~5: ❌** SLA estourado. `EXPLAIN`: leitura do rollup **O(dias×tenants)**, **0 full scan histórico**, sem external merge (`somaHistorico` 2ms, `por_hora jsonb REDE` 82ms, `receitaPorFranquia REDE` 2ms). |
| **6 — Concorrência extrema** | `gate11/concorrencia.ts` — 20 recomputes concorrentes do mesmo dia + 40 inserções/cancelamentos simultâneos | ✅ **7/7**. **0 deadlock** (40P01), **1 única linha** de rollup por (tenant,dia), estado final == origem **ao centavo** (advisory `pg_advisory_xact_lock` + `DELETE`+`INSERT` na mesma txn). |
| **7 — Recuperação** | `gate115/recuperacao.ts` — `docker kill` do backend no meio do backfill (250k, 300d) | ✅ **7/7**. Toda linha sobrevivente bate com a origem (txn por dia — **sem dia parcial**). Backend reinicia sozinho. **O BullMQ retoma o job stalled AUTOMATICAMENTE** (sem re-enfileirar) até D-1. Idempotente. Reconciliação final **R$ 0,00**. |
| **8 — Corrupção controlada** | `gate115/corrupcao.ts` — linha alterada / apagada / receita torta em R$ 0,03 | ✅ **9/9**. `reconciliar()` detecta os 3 com **delta exato**. `GET /rollup/reconciliacao` → 200 com `ok:false` + `divergencias` (**nunca** 200 vazio). Cron `runDaily()` com rollup corrompido → **`captureException` (Sentry)**, nunca warning silencioso. `recomputarDia` recompõe → `ok:true`. |
| **9 — Resiliência** | `gate115/resiliencia.ts` — `docker pause` do Postgres durante consultas | ✅ **10/10**. Request **não pendura** (resolve em 30s = `query_timeout`), **`503`** limpo (não 200 falso, não crash do processo), **`X-Request-Id` preservado** na resposta de erro. `/health/live` continua 200. `docker unpause` → **recuperação automática em 2s**, sem restart. |
| **10 — Multi-tenant** | `gate11/ofensivo.ts` §7 | ✅ B forçando `?tenantId=A` recebe os números de **B** (nunca de A). `rollup/status` e `rollup/backfill` → **403** p/ franquia e DRIVER. `rollup/reconciliacao` escopado/negado. Fail-closed: `TENANT_ADMIN` sem tenant → 403. |
| **11 — Exportações** | `gate10/export-sanitize.ts` | ✅ Exportação de Analytics é **client-side** (`frontend/.../shared.tsx`) sobre os payloads dos endpoints — agora servidos pelo rollup, **mesma consistência** provada na paridade da Fase 3. Sanitizadores CSV/formula-injection e HTML-escape **inalterados** e verdes (16/16). Não há truncamento (os endpoints devolvem `toBarData` já agregado, 6–24 itens). **"Email" de exportação não existe** como capacidade de backend (consistente com CLAUDE.md — aba Exportações é mock). |
| **12 — Ofensivo final** | `gate11/ofensivo.ts` §12 | ✅ **14/14**. SQLi / JSON / XSS / path traversal / oversize (4 KB) em `?tenantId` → 4xx, **nunca 500**. Tabela `analytics_rollup_diario` intacta. `desde`/`ate` inválidos → 400. Header injection (CRLF via socket cru) **não injeta `Set-Cookie`**. Mass-assignment: body do backfill é `{desde?,ate?}` tipado. |
| **13 — Capacidade de longo prazo** | medição real + projeção | ✅ **Sustentável.** Rollup medido: **~2,1 KB/linha** (com overhead fixo inflado — 3.240 linhas). Projeção **500 franquias × 365 × 5 anos = 912.500 linhas ≈ 1,84 GB** (heap + índices). ~1% do tamanho de `corridas` na mesma janela (~100 GB a 50M/ano). Backfill de 5 anos = 1.825 recomputes-de-dia (não O(linhas)). Cron = 2 dias/noite = trivial. **Nenhum particionamento necessário na próxima década.** |

---

## 3 · FASE 5 — NÚMEROS REAIS (o motivo do bloqueio)

Bancada: 4 vCPU / 8 GiB, `DB_POOL_MAX=20`. Franquia BIG = 2M corridas; rollup = 3.240 linhas.
**Medição isolada com token renovado** (`gate115/perf.ts`) — o `escala.ts` original media latência de **401** porque logava antes do backfill de 40 min e o access-token (TTL 15 min) expirava.

| Endpoint | conc 1 (p95) | conc 5 (p95) | conc 20 (p95) | SLA |
|---|---|---|---|---|
| `/analytics/executivo` · franquia | **131–181 ms** ✅ | 773 ms ❌ | 775 ms ❌ | 500 ms |
| `/analytics/financeiro` · franquia | **127–198 ms** ✅ | 327 ms ✅ | 969 ms ❌ | 500 ms |
| `/analytics/operacional` · franquia | **162–230 ms** ✅ | 210 ms ✅ | 792 ms ❌ | 500 ms |
| `/analytics/corridas` · franquia | **123–183 ms** ✅ | 200 ms ✅ | 714 ms ❌ | 500 ms |
| `/analytics/executivo` · REDE | **350–571 ms** ✅ | 733 ms ✅ | 2.389 ms ❌ | 1.000 ms |
| `/analytics/financeiro` · REDE | **271–353 ms** ✅ | 1.175 ms ❌ | 2.516 ms ❌ | 1.000 ms |
| `/analytics/comparativos` · REDE (**rollup puro**) | **31–61 ms** ✅ | 44 ms ✅ | **190 ms** ✅ | 1.000 ms |

**Leitura:** a query de rollup **não é o gargalo**. `comparativos` (que só consome `getFranquias()` → `GROUP BY` sobre o rollup) segura o SLA **até conc=20**. Quem não segura é:
- **`getExecutivo`** — além do rollup, faz *fan-out* pra `MotoristasService.getStats` + `PassageirosService.getStats` + `TrackingService.getDriversOnline` (+ `receitaCidadeFranquiaDoRollup` no master) = 4–5 queries extra por request.
- **`getFinanceiroReal`** — chama o **motor de DRE da Controladoria** (`dreTenant`/`dreMatriz`) que usa **advisory xact lock** (Controladoria Gate 4). Sob concorrência, N requests de `/analytics/financeiro` **serializam** nesse lock → o 1,17 s a conc=5 e o 2,5 s a conc=20.
- **CPU**: 4 vCPU saturam a partir de ~conc 3–5 para qualquer agregação (p50 de `executivo` sobe de 89 ms → 671 ms de conc 1 → 20, ~7,5× para 20× de carga = saturação linear clássica).

### Para desbloquear a certificação plena são necessários (fora do escopo deste gate ou de hardware):
1. **Rodar a Fase 5 em hardware de produção** (≥ 16 vCPU, pool maior, idealmente réplica de leitura) com **50M corridas / 500 franquias** populados.
2. **Tirar o fan-out não-rollup do caminho quente:**
   - `/analytics/financeiro`: o bloco `dre` do motor da Controladoria não deveria segurar o advisory lock de escrita num endpoint de dashboard de alta frequência — cachear (TTL curto) ou servir de um snapshot.
   - `/analytics/executivo`: `motoristasAtivos`/`passageirosAtivos`/`online` podem vir de contadores materializados / cache, não de `COUNT` + tracking ao vivo por request.

Nada disso é do Rollup Engine. O Gate 11 **cumpriu seu objetivo** (Gate 10.5 media `/analytics/executivo` **14 s** a 1M corridas com agregação ao vivo; agora são **131 ms** serial). O que resta é uma camada acima.

---

## 4 · REGRESSÃO / BUILD

- `tsc --noEmit`: **limpo**
- `nest build`: **limpo**
- **jest: 2257 / 2257** (187 suites) — baseline era 2253; +4 dos testes novos (jwt infra-503, validação de data do backfill, `enfileirarBackfill`/`runBackfill`).
- gate11: `reconciliacao` 53/53 · `concorrencia` 7/7 · `ofensivo` 14/14
- gate115: `ia` 23/23 · `corrupcao` 9/9 · `resiliencia` 10/10 · `recuperacao` 7/7
- gate10: `export-sanitize` 16/16 (sem regressão)

---

## 5 · ARQUIVOS ALTERADOS

**Código de produção:** `src/analytics/{analytics-rollup.service,analytics.controller,analytics-rollup-scheduler.service,analytics-rollup.processor}.ts` · `src/ai/{ai.service,ai.module}.ts` · `src/auth/strategies/jwt.strategy.ts` · `src/auth/guards/jwt-auth.guard.ts` · `src/database/migrations/1700000130000-Gate11AnalyticsRollup.ts` · `docker-compose.yml`
**Specs:** `analytics.controller.spec.ts` · `analytics-rollup-scheduler.service.spec.ts` · `ai.service.spec.ts` · `jwt.strategy.spec.ts`
**Harnesses:** `scripts/audit/gate11/{_lib,reconciliacao,concorrencia,ofensivo,escala}.ts` · `scripts/audit/gate115/{ia,corrupcao,recuperacao,resiliencia,perf}.ts` (novos)
**Local (não versionado):** `backend/.env` `DB_PASSWORD` corrigido para o valor real do container (estava com a senha antiga → migrations/harnesses do host não conectavam). Infra: Docker data-root movido para `D:\DockerData` (junção NTFS) — o `C:` estava com **0 byte livre**, era o bloqueio real do Gate 11 ("Docker travou").

---

## 6 · RESUMO — o que assinar hoje

| | |
|---|---|
| **Rollup Engine (correção + resiliência + segurança)** | 🟢 **CERTIFICADO** — migração, backfill (correto, idempotente, retomável, assíncrono), reconciliação R$ 0,00, concorrência sem perda, detecção de corrupção + Sentry, resiliência 503 + auto-recuperação, isolamento multi-tenant, ofensivo, IA sobre rollup, latência **serial** dentro do SLA, capacidade 5 anos sustentável. |
| **SLA `P95 < 500ms` sob concorrência** | 🔴 **REPROVADO** na bancada — causa fora do rollup (fan-out não-rollup + advisory lock da Controladoria + 4 vCPU). Precisa de hardware de produção + otimização da camada acima. |
| **Escala 50M / 500 franquias** | ⚪ **NÃO PROVADO** — limite físico da bancada. Argumento estrutural (EXPLAIN) aceito, prova populada pendente. |

**A `🟢 GATE 11.5 — PRODUCTION CERTIFIED` fica bloqueada até os itens do §3 serem fechados.**
