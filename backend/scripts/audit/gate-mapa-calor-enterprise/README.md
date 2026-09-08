# Gate Mapa de Calor Enterprise — harness

Auditoria da refatoração do Mapa de Calor para arquitetura de snapshots agregados
(`backend/src/heatmap/`, migration `1700000136000`).

Todos os scripts rodam contra **API + Postgres + Redis reais** (não mocks). Cada
um seeda e limpa os próprios dados (prefixo `GMCE-*` / `gmce-*`).

## Pré-requisitos

```bash
# stack de pé + migrations aplicadas
docker compose up -d
cd backend && npm run migration:run

# backend rodando na 3001 (container ou `node dist/main.js`)
```

## Scripts

| Script | O que prova |
|---|---|
| `smoke-reconciliacao.ts` | Engine materializa `heatmap_snapshots`; `GET /heatmap` servido de snapshot **reconcilia ao centavo** com a agregação direta de `corridas`; caminho misto (histórico + hoje); camadas escopadas por tenant; comparativo; `/heatmap/status`. |
| `seguranca.ts` | IDOR/cross-tenant; escalação de privilégio (papel de franquia / DRIVER nas rotas Matriz → 403); parameter pollution; SQLi em `layers`/`tenantIds`/datas; JWT forjado; enumeração; no-leak. |
| `observabilidade.ts` | 6 métricas Prometheus expostas em `/metrics`; cache hit/miss no payload (`meta.cacheHit`) e no contador; `/heatmap/status` (hitRate, ttl, linhas, reconciliação). |
| `escala.ts` | Seed em massa (`generate_series`) de um tenant GIGANTE + rede de N tenants; backfill via engine; P50/P95/P99 serial + concorrência (10, 20) dos 3 modos vs. caminho ao vivo forçado. |

## Rodar

```bash
cd backend
npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/smoke-reconciliacao.ts
npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/seguranca.ts
npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/observabilidade.ts

# escala — parametrizável via env
GIGANTE_CORRIDAS=1000000 REDE_TENANTS=200 REDE_CORRIDAS_CADA=3000 DIAS=180 \
  npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/escala.ts
# reusar o seed e só medir:
SKIP_SEED=1 npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/escala.ts
```

## Resultado de referência (2026-09-05)

Bancada: 4 vCPU · Postgres/Redis em Docker · 2,84 M corridas / 319 tenants · GIGANTE = 1 M corridas / 180 dias.

| Modo | serial P95 | conc-20 P95 | Meta < 500 ms |
|---|---|---|---|
| 1 — Rede Completa | 17 ms | 267 ms | ✅ |
| 2 — Franquia (1 M) | 50 ms | 266 ms | ✅ |
| 3 — Comparativo | 7 ms | 93 ms | ✅ |

Backfill de 180 dias: 162 s → 452 114 linhas de snapshot. Reconciliação forense: 0 divergência.

Ressalva: os tiers de 5 M corridas / 5 000 franquias não foram populados na bancada
(`statement_timeout` no seed em massa). Como o custo do endpoint é `O(células × dias)`,
independente do volume total de histórico, a extrapolação é direta.

Ver relatório completo: `GATE-MAPA-CALOR-ENTERPRISE-CLOSURE.html`.
