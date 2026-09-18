# DR_AND_CAPACITY.md — Disaster Recovery, Continuidade e Capacity Planning

> Gate 6 — Enterprise Hardening. Este documento é a fonte da verdade
> operacional para backup, recuperação, failover e crescimento.

---

## 1. Objetivos de recuperação (compromisso)

| Métrica | Alvo | Como é atingido |
|---|---|---|
| **RPO** | ≤ 5 min | WAL archiving contínuo (`archive_command`, `archive_timeout=300s`) + streaming replication para o standby |
| **RTO** (perda do primário) | ≤ 15 min | promoção do standby (`pg_ctl promote` / Patroni) + repontar o PgBouncer |
| **RTO** (corrupção lógica / DROP acidental) | ≤ 1 h | PITR: último base backup + replay do WAL até o timestamp anterior ao incidente (`scripts/backup/td-pitr-restore.sh`) |
| **MTTR** (queda de processo) | < 30 s | `restart: unless-stopped` + healthcheck + 2 réplicas do backend |
| **Detecção de incidente** | < 2 min | Prometheus + Alertmanager (regras em `docker/observability/alert-rules.yml`) |

---

## 2. Backup (F-01)

`scripts/backup/td-backup.sh`, rodado pelo container `backup` (crond):

| Frequência | Comando | Conteúdo |
|---|---|---|
| Diário 03:00 | `full` | `pg_basebackup` (físico, `.tar.gz`) + `pg_dump -Fc` (lógico) + `sha256` |
| Horário | `incremental` | força `pg_switch_wal()` + confirma que o segmento chegou ao arquivo |
| Semanal (dom 04:30) | `verify` | restaura o último dump num DB descartável e confere contagens |

**Retenção:** 30 dias de full backups, 35 dias de WAL. Configurável via
`RETAIN_FULL_DAYS` / `RETAIN_WAL_DAYS`.

**Offsite (produção):** definir `OFFSITE_CMD` para sincronizar `BACKUP_DIR` +
`WAL_ARCHIVE_DIR` para object storage **com versionamento e object-lock**
(S3 Object Lock / R2). Sem offsite, um incidente no host leva backup junto.

---

## 3. PITR — Point-in-Time Recovery (F-02)

```bash
# Restaurar o estado às 14h03 de 02/09 (antes de um incidente)
BACKUP_DIR=/var/lib/postgresql/backups WAL_ARCHIVE_DIR=/var/lib/postgresql/wal_archive \
  scripts/backup/td-pitr-restore.sh '2026-09-02 14:03:00-03' /tmp/pitr

pg_ctl -D /tmp/pitr -o '-p 5599' start        # sobe read-only, faz replay, promove
psql -p 5599 -d techdriver_db -c "SELECT count(*) FROM audit_logs"
```

Pré-requisitos no `postgresql.conf` (já aplicados): `wal_level=replica`,
`archive_mode=on`, `archive_command`, `archive_timeout=300s`.

---

## 4. High Availability (F-03)

`docker-compose.gate6.yml` sobe `postgres` (primário) + `postgres-standby`
(streaming replication via `pg_basebackup -R`).

**Failover manual (documentado):**
1. Confirmar que o primário está irrecuperável.
2. No standby: `pg_ctl promote` (ou deixar o Patroni fazer).
3. Repontar o PgBouncer: `DB_HOST=postgres-standby`.
4. `docker compose restart backend` (pega o novo host).
5. Provisionar um novo standby a partir do novo primário.

**Produção real:** substituir o failover manual por **Patroni + etcd** (ou um
Postgres gerenciado com Multi-AZ). O compose entrega a topologia; a automação
de promoção é a última milha.

**Lag de replicação** é exportado como `pg_replication_lag` e alertado acima de
60 s (RPO em risco).

---

## 5. Segurança de banco (F-04, F-05, F-07, F-10)

| Item | Estado |
|---|---|
| Papel da aplicação | `techdriver_app` — LOGIN, **sem SUPERUSER**, sem CREATE no schema; só SELECT/INSERT/UPDATE/DELETE nas tabelas de dados |
| Papel de migration | `techdriver` (migrator) — usado só pelo `migration:run` no deploy, nunca pelo processo da API |
| Pool | PgBouncer (transaction mode, `DEFAULT_POOL_SIZE=25`, `MAX_CLIENT_CONN=1000`) |
| `audit_logs` | imutável — triggers bloqueiam UPDATE/DELETE/TRUNCATE; hash-chain SHA-256; `SELECT ok FROM audit_logs_verify_chain()` no CI e no cron de retenção |
| Timeouts | `statement_timeout=30s`, `lock_timeout=10s`, `idle_in_transaction_session_timeout=60s` |
| TLS em trânsito | Caddy termina TLS no edge (HSTS, TLS 1.2+); `DB_SSL=true` + `DB_SSL_CA` valida a cadeia (`rejectUnauthorized`) — não mais `false` |
| RLS (F-14) | policies instaladas e habilitadas (`FORCE`) nas tabelas financeiras/auditoria; **inerte** (`app.bypass_rls=on` no papel) até a Fase B/C do rollout |

### Rollout do RLS (Fase B → C)
- **Fase B:** deploy do `RlsInterceptor` completo (transação por request +
  `SET LOCAL` + `EntityManager` via AsyncLocalStorage) com `DB_RLS_ENFORCED=true`
  em staging; validar a suíte + tráfego real.
- **Fase C:** `ALTER ROLE techdriver_app RESET app.bypass_rls;` em produção —
  a partir daí, request sem GUC não enxerga nada (fail-closed).

---

## 6. Rotação de segredos (F-08)

```bash
# 1. nova chave
openssl rand -hex 32
# 2. deploy: ENCRYPTION_KEY=<nova>  ENCRYPTION_KEY_PREVIOUS=<antiga>
# 3. recriptografar (uma vez)
npx ts-node -r tsconfig-paths/register scripts/reencrypt-secrets.ts
# 4. deploy removendo ENCRYPTION_KEY_PREVIOUS
```

`JWT_SECRET`: rotacionar invalida sessões (aceitável) — para rotação sem
impacto, aceitar dois secrets por 15 min (janela do access token).

**Produção:** mover `.env` para Vault / cloud secrets manager. O
`docker-compose.gate6.yml` continua lendo de env — o Vault injeta as env no
container (Vault Agent / `vault kv get`), sem mudar a aplicação.

---

## 7. Observabilidade (F-11, F-12)

| Componente | Porta | O quê |
|---|---|---|
| `/api/v1/metrics` | — | Prometheus (autenticado por `METRICS_TOKEN`) — http requests, latência, payment ops, ws connections |
| `/api/v1/health/live` | — | liveness K8s — só o processo |
| `/api/v1/health/ready` | — | readiness K8s — 503 se o banco cair |
| `/api/v1/health` | — | diagnóstico rico (db + redis + bullmq) |
| Prometheus | interno | scrape + regras de alerta |
| Alertmanager | interno | → webhook Slack/Discord (`ALERT_WEBHOOK_URL`) |
| Loki + Promtail | interno | agregação dos logs JSON de todos os containers |
| Grafana | 127.0.0.1:3002 | dashboard "TechDriver — SLO & Infraestrutura" (provisionado) |

`validateEnv()` **falha o boot em produção** sem `SENTRY_DSN`, `METRICS_TOKEN`
e `ALERT_WEBHOOK_URL` (escape: `ALLOW_DEGRADED_OBSERVABILITY=true`, auditável).

---

## 8. Capacity Planning (F-17)

### Medido (Gate 4 / Gate 6)
- DRE completa (11 queries agregadas) sobre **95k linhas**: **53 ms**.
- Bitmap Index Scan em todas as queries quentes (migration 1700000121000).
- Consolidação de 15 franquias: 536 ms (~35 ms/franquia — O(N), ver F-01 do Gate 5).
- 500 fechamentos concorrentes → 1 fechamento, sem degradação.

### Projeção para escala nacional
| Dimensão | Alvo | Ação quando se aproximar |
|---|---|---|
| Franquias | 500 | Consolidação: trocar o loop O(N) por 1 query `GROUP BY tenant_id` + réplica de leitura para relatórios |
| Transações (`wallet_transactions`, `payments`) | 50 M | Particionamento por range de `created_at` (mensal); `pg_partman`; mover relatórios para a réplica |
| Conexões | 1000 clientes | PgBouncer transaction pooling já cobre; escalar `DEFAULT_POOL_SIZE` com a RAM do primário |
| `audit_logs` | crescimento linear | particionar por mês; export append-only para object storage; a tabela nunca é podada (F-05/F-13) |
| Storage | — | alerta de disco < 15% (Prometheus); baseline: medir MB/mês por franquia após 30 dias de piloto |

### Teste de carga (Fase 12 — pendente de infra dedicada)
O teste de 50 M de transações / 1000 franquias exige um ambiente de carga
dedicado (não cabe no host de dev). Roteiro pronto:
`scripts/audit/controladoria/gate4-escala.ts` parametrizado para volumes
maiores + `k6` contra a API (mesmo harness usado na certificação do Financeiro).
Executar em staging com o `docker-compose.gate6.yml` antes do go-live nacional.
