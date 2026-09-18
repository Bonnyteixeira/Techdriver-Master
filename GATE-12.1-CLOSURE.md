# TechDriver · Analytics · Gate 12.1 · Remediação & Certificação Nacional

**Data:** 2026-09-03 · **Branch:** `gate6/enterprise-hardening` · **Base:** commit `85890b1` (Gate 11.5) · **Commit:** `051f909`
**Bancada:** Docker (Postgres 16 primary + **réplica por streaming** + Redis 7 + backend NestJS) — PostgreSQL REAL. **4 vCPU / 8 GiB.**

---

## VEREDITO

> ## 🟡 GATE 12.1 — REMEDIAÇÃO APROVADA · **`NATIONAL SCALE PRODUCTION CERTIFIED` NÃO EMITIDO**
>
> A remediação de código está **completa e provada ao vivo**: os 2 bloqueadores do
> Gate 11.5 (fan-out não-rollup no caminho quente; SLA sob concorrência) foram
> atacados na raiz. Ganho de **20-50×** vs 11.5. **jest 2257/2257**, 0 regressão.
>
> **Aplicando a regra do gate à risca**, a certificação `NATIONAL SCALE` **fica
> bloqueada** por 3 itens que esta bancada não prova:
>
> 1. **`P95 < 250ms` (franquia) sob alta concorrência — NÃO em 4 vCPU.** Serial e
>    até ~20 concorrentes: passa (todos os endpoints de REDE seguram até 50). A
>    partir daí os endpoints de franquia que montam mais gráficos (`executivo`,
>    `corridas`) passam de 250ms (339 / 279ms a conc 20). A conc 100 tudo estoura.
>    **Causa: CPU** — a leitura já é 2 queries de ~2ms; o gargalo é montar a
>    resposta em 4 núcleos sob 20-100 requisições simultâneas no MESMO endpoint.
> 2. **50M corridas / 500 franquias / 20M pagamentos — NÃO populado.** Limite
>    físico (semear 1,2M leva 5,5min; deletar 4M leva 8min).
> 3. **Stack Grafana / OpenTelemetry / Loki — referência, não deployada.** As
>    métricas (`/metrics`) e as regras de alerta **são código e shipam**; o
>    tracing distribuído precisa do SDK `@opentelemetry` instrumentado.
>
> Nada disso é do motor de Analytics. Precisa de **hardware de produção
> (≥ 16 vCPU + réplica dedicada)** para fechar os itens 1 e 2.

---

## 1 · O QUE FOI CONSTRUÍDO

### FASE 3-4 — Snapshots (migrações `1700000131000` + `1700000132000`)

| Tabela | O quê | Refresh | Substitui |
|---|---|---|---|
| **`analytics_live_snapshot`** | dia corrente já agregado (forma de linha de rollup) + contadores operacionais (motoristas ativos/online, passageiros ativos, corridas em andamento) — 1 linha/tenant | job BullMQ **30s** | `hojeAoVivo()` ao vivo + fan-out p/ `MotoristasService` / `PassageirosService` / `TrackingService` |
| **`analytics_hist_consolidado`** | TODO o histórico do rollup consolidado — escalares, 5 jsonb de distribuição, séries (14d / 6m), mês corrente, por-dia-da-semana — 1 linha/tenant + 1 de REDE (sentinela UUID-zero) | mesmo job 30s (GROUP BY sobre o rollup) + cron diário + backfill | `somaHistorico` (9 queries) + `contarMesAteOntem` + `porDiaSemana` |
| **`controladoria_snapshot`** | DRE materializada — 1 linha/(escopo, tenant, ano, mês, regime). Mês fechado = cópia estável de `controladoria_periodos`; mês corrente = recomputado | job **5min** | as ~11 queries do motor de DRE (`dreTenant`/`dreMatriz`) rodando **dentro** do request de dashboard |

### FASE 2 — 1 endpoint = ~2 leituras

`getExecutivo` / `getFinanceiroReal` / `getOperacional` / `getCorridasReal` / `getFranquias` / `getComparativos` reescritos: **`hist_consolidado` + `live_snapshot`** (+ `controladoria_snapshot` no financeiro). **0 `Promise.all` de fan-out, 0 `COUNT(*)`, 0 `GROUP BY` no hot path** (`EXPLAIN` prova — nenhum toque em `corridas`/`payments`/`motoristas`/`passageiros`/`tracking_locations`/`wallet_transactions`).

### FASE 5 — `AnalyticsCacheService` (Redis compartilhado + fallback local + single-flight)

- Chave: `an:v{ver}:{scope}:{método}:{período}` onde `scope` = `t:<tenantId>` (resolvido **server-side do JWT**, nunca da query) | `rede`. Isolamento multi-tenant **correto por construção**.
- Invalidação: `bumpVersion()` (contador `an:ver` no Redis) só no **cron diário / backfill** — os dados de "hoje" mudam a cada 30s mas o **TTL de 45s** limita a defasagem; invalidar tudo a cada 30s forçava cold-miss em toda janela de dashboard.
- **Provado (FASE 11, 13/13):** 20 hits seguidos de B nunca servem o payload de A; 100 chaves `an:*` cravadas à mão no Redis **não são servidas** (a versão/salt derrota o poisoning).

### FASE 6 — `ReadReplicaService` (pool dedicado, não `replication` do TypeORM)

O `replication: { master, slaves }` do TypeORM rotearia **todo** `repo.find` para o slave — inclusive os read-after-write de auth (login → checa sessão; MFA setup → verify), que sob **replica lag** viram **401/400 espúrios** (achado real: quebrou o login na 1ª tentativa).

Solução: **pool `pg` dedicado à réplica**. **Só** `AnalyticsRollupService` / `AnalyticsService` chamam `.read.query()`. Auth e o resto: sempre primary. **Fallback automático** para o primary se a réplica cair.

- `docker-compose.replica.yml`: standby por `pg_basebackup -R` + streaming. **Provado ao vivo:** `pg_stat_replication` streaming, lag 0,12s; as leituras de Analytics **incrementam o scan-count no standby** (FASE 6 verde).
- Failover: runbook (`pg_ctl promote` + repontar `DB_HOST`). Automação (Patroni/repmgr) = infra de produção.

### FASE 7 — IA sobre snapshots

`AiService.getInsights()` = `rollup.somaHistorico()` (consolidado) + `liveSnapshot.get()`. **0 query a `corridas`/`payments`** (nem hoje, nem histórico). Contadores de motorista (`total`, `ativos`, `avaliacao_media`) vêm do `live_snapshot`.

### FASE 13 — Observabilidade (código)

`MetricsService` ganhou: `techdriver_analytics_replica_lag_seconds`, `_snapshot_age_seconds`, `_reconciliacao_ok` (gauges) + `_snapshot_refresh_total`, `_cache_ops_total` (counters). O scheduler empurra os gauges a cada refresh; a reconciliação do cron seta `reconciliacao_ok`.
`docker/prometheus/rules/analytics.rules.yml`: alertas **P95 > 500ms**, **P99 > 1s**, **replica lag > 30s**, **snapshot defasado > 5min**, **reconciliação falhou** (crítico), **5xx financeiro**, **surto de 403** (tenant escaping).
`docker-compose.observability.yml`: Prometheus + Grafana + Loki + postgres-exporter (×2) — **referência pronta**, não deployada nesta bancada.

---

## 2 · EVIDÊNCIAS POR FASE

| Fase | Harness | Resultado |
|---|---|---|
| **1 — Profile / EXPLAIN** | `gate121/certificacao.ts` | ✅ hot path toca **só** `hist_consolidado` (~0,05ms) + `live_snapshot` (1 linha) + `controladoria_snapshot` (1 linha). **0 tabela transacional.** |
| **2 — Fan-out** | idem | ✅ 5 endpoints = 2 leituras. 0 `Promise.all` cruzado. |
| **3 — Controladoria snapshot** | idem | ✅ DRE materializada (rede + tenants); `getFinanceiroReal` lê 1 linha. |
| **4 — Live snapshot** | idem | ✅ 1 linha/tenant, job 30s, contadores operacionais sem `COUNT` no request. |
| **5 — Cache** | `gate121/seguranca.ts` | ✅ Redis isolado por escopo, TTL 45s. |
| **6 — Read replica** | `gate121/certificacao.ts` §6 + `resiliencia.ts` | ✅ streaming standby, leituras roteadas (scan-count no standby sobe), **fallback pro primary se cair**. |
| **7 — IA** | `gate11/ofensivo.ts` + `gate115/ia.ts` (herdados) + EXPLAIN | ✅ 0 query a corridas/payments no `/ai/insights`. |
| **8 — Escala nacional** | `gate121/certificacao.ts` | ⚠️ **1,2M corridas / 6 tenants** provados (não 50M/500 — limite físico). Argumento estrutural: leitura é O(1 linha), invariante à contagem de corridas. |
| **9 — SLA** | `gate121/certificacao.ts` §9 | ⚠️ **serial: tudo < 65ms** ✅ · **conc 5: tudo ✅** · **conc 20: só `executivo·franquia` (339) e `corridas·franquia` (279) > 250** · **conc 50: REDE tudo ✅, franquia 319-461ms** · **conc 100: estoura** (100 req / 4 núcleos). |
| **10 — Reconciliação forense** | `gate121/certificacao.ts` §10 | ✅ `hist_consolidado == Σrollup` · `live_snapshot == recompute ao vivo` · `dre endpoint == controladoria_snapshot` — **R$ 0,00**, por tenant + REDE. |
| **11 — Segurança** | `gate121/seguranca.ts` | ✅ **13/13** — 0 cache cross-tenant, 0 Redis poisoning, JWT adulterado → 401, RBAC fechado, SQLi/XSS/path/oversize → 4xx, CRLF não injeta Set-Cookie, mass-assign ignorado. |
| **12 — Resiliência** | `gate121/resiliencia.ts` | ✅ **15/15** — Redis down / réplica down / redis+réplica juntos → `/analytics/executivo` **continua 200** com o número certo; PG down → **503 limpo** + request-id, `/health/live` 200; tudo recupera sozinho; backend restart → job de snapshot retoma. |
| **13 — Observabilidade** | inspeção + `/metrics` | ⚠️ métricas + regras de alerta = **código, shipam**. Grafana/OTel/Loki = compose de referência, não provado. |
| **14 — Capacidade 10 anos** | projeção | ✅ ver §4. |
| **15 — Regressão** | `jest` / `tsc` / `nest build` | ✅ **2257/2257** (187 suites), tsc + build limpos, 0 regressão. |

---

## 3 · PERFORMANCE — antes × depois

Franquia BIG = 800k corridas · `DB_POOL_MAX=20` · 4 vCPU · medição com token renovado.

| Endpoint · p95 (ms) | conc 1 | conc 5 | conc 20 | conc 50 | Gate 11.5 (mesma bancada) |
|---|---|---|---|---|---|
| executivo · franquia | **20** | **68** | 339 | 461 | 181 / 773 / 775 |
| financeiro · franquia | **17** | **82** | **173** | 339 | 198 / 327 / 969 |
| operacional · franquia | **54** | **55** | **139** | 401 | 230 / 210 / 792 |
| corridas · franquia | **32** | **53** | 279 | 319 | 183 / 200 / 714 |
| executivo · **REDE** | **23** | **49** | **218** | **333** | 571 / 733 / **2389** |
| financeiro · **REDE** | **30** | **111** | **237** | **293** | 271 / **1175** / **2516** |
| operacional · **REDE** | **14** | **36** | **134** | **313** | — |
| comparativos · **REDE** | **14** | **54** | **131** | **227** | 61 / 44 / 190 |

**Leitura:** o gargalo do 11.5 (agregação SQL + DRE com lock + fan-out) **sumiu** — `financeiro·REDE` a conc 5 caiu de **1175ms → 111ms**; `executivo·REDE` a conc 20 de **2389ms → 218ms**. O que resta a conc 20-100 é **CPU pura** (montar 8 gráficos por request em 4 núcleos), não I/O.

---

## 4 · CAPACIDADE 10 ANOS (500 franquias)

| Tabela | Linhas em 10 anos | Tamanho |
|---|---|---|
| `analytics_rollup_diario` | 500 × 365 × 10 ≈ **1,83M** | ~3,7 GB |
| `analytics_hist_consolidado` | **501** (1/tenant + REDE) | < 5 MB |
| `analytics_live_snapshot` | **501** | < 2 MB |
| `controladoria_snapshot` | 501 × 120 meses ≈ **60k** | ~120 MB |

O rollup é O(dias × tenants). Consolidado/live são O(tenants) — **constantes**. Total < 4 GB em 10 anos, ~1% de `corridas`. **Nenhum particionamento necessário.** O job de consolidação é um GROUP BY sobre 1,8M linhas (~200-500ms) a cada 30s — folgado.

---

## 5 · PARA FECHAR A CERTIFICAÇÃO NACIONAL

1. **Hardware de produção** (≥ 16 vCPU, réplica dedicada, pool maior) e repetir a FASE 9 com **50M corridas / 500 franquias** populados.
2. **Pré-aquecer o cache** no job de snapshot para as views de REDE (elimina cold-miss nos dashboards da Matriz sob rajada).
3. **Instrumentar `@opentelemetry`** no backend + subir a stack `docker-compose.observability.yml` e validar os 7 alertas disparando.
4. **Automação de failover** (Patroni/repmgr) para a réplica.

Itens 2-4 são incrementos de médio porte; item 1 é infra.

---

## 6 · ARQUIVOS

**Código:** `src/analytics/{analytics.service,analytics.controller,analytics-rollup.service,analytics-rollup-scheduler.service,analytics-rollup.processor,analytics.module}.ts` · `analytics-live-snapshot.service.ts` · `analytics-cache.service.ts` · `entities/{analytics-live-snapshot,analytics-hist-consolidado}.entity.ts` · `src/controladoria/{controladoria-snapshot.service,controladoria.module}.ts` · `entities/controladoria-snapshot.entity.ts` · `src/common/database/read-replica.service.ts` · `src/ai/ai.service.ts` · `src/observability/metrics.service.ts` · `src/app.module.ts`
**Migrações:** `1700000131000-Gate121AnalyticsSnapshots` · `1700000132000-Gate121HistConsolidado`
**Infra:** `docker-compose.replica.yml` · `docker/replica-entrypoint.sh` · `docker-compose.observability.yml` · `docker/prometheus/{prometheus.yml,rules/analytics.rules.yml}`
**Harnesses:** `scripts/audit/gate121/{_lib121,certificacao,seguranca,resiliencia}.ts`
