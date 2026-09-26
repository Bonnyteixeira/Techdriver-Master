# ADR-0001 — Multi-tenancy com schema compartilhado + `tenant_id` + RLS

- **Status**: Aceito · **Decidido**: início do projeto (2025-11); RLS em 2026-09 (Gate 6) · **Registrado**: 2026-09-25 · **Atualizado**: 2026-09-26 (RLS Fase A → **Fase B**)

## Contexto

Cada cidade/operação (própria, franquia, White Label) é um *tenant* cujos dados não
podem vazar para outro. Ao mesmo tempo a Matriz precisa, o tempo todo, de visão
consolidada da rede (DRE, royalties, analytics, mapa de calor nacional). A rede
alvo é de centenas de tenants.

## Decisão

**Um único schema** PostgreSQL; toda tabela operacional tem `tenant_id`.
Isolamento em duas camadas:

1. **Aplicação** — `resolveTenantScope` / `assertTenantAccess` /
   `resolveScope`: papel de franquia é **sempre** travado no `tenantId` do JWT
   (o valor vindo do corpo/query é ignorado — *fail-closed*); papel da Matriz
   escolhe o tenant. `rbac-coverage.spec.ts` garante no CI que toda rota tem
   `@Roles`.
2. **Banco** — Row-Level Security (migration `Gate6RowLevelSecurity`) em
   tabelas financeiras e de auditoria, filtrando por `app.current_tenant`. Rollout
   faseado: instalada inerte (`app.bypass_rls = on` padrão do papel da app), depois
   interceptor que seta a GUC por request, e por fim o corte (`RESET bypass_rls`).

## Alternativas descartadas

- **Schema-per-tenant** — N schemas × ~170 tabelas: cada migration roda N vezes
  (e pode falhar no meio da rede), pools/conexões multiplicam, e toda consulta de
  rede vira `UNION` de N schemas. Isolamento melhor contra bug de escopo, mas o
  custo operacional não se paga no porte atual.
- **Banco por tenant** — idem, com custo de infraestrutura linear.

## Consequências

- ✅ Uma migration, um pool, agregação de rede em SQL simples.
- ⚠️ Um bug de escopo na aplicação vaza dados — por isso cada módulo passou por
  teste ofensivo de IDOR/cross-tenant contra a API real (ver SECURITY.md) e o RLS
  existe como rede de segurança.
- ⚠️ Índices compostos começando por `tenant_id` são obrigatórios nas tabelas quentes.
- 🔜 Concluir a fase C do RLS (abaixo) antes de escalar a rede para dezenas de
  franqueados.

## Estado do RLS

| Fase | O que significa | Estado |
|---|---|---|
| **A** — instalado, inerte | policies + `FORCE ROW LEVEL SECURITY` em 10 tabelas; papel `techdriver_app` com `app.bypass_rls = on` por padrão | ✅ 2026-09 (Gate 6) |
| **B** — interceptor ligado | request de papel de franquia roda com o tenant do JWT **dentro** do Postgres | ✅ **2026-09-26** (`9d2e9b1`) |
| **C** — corte do bypass | `ALTER ROLE techdriver_app RESET app.bypass_rls`: o que não declarar contexto não vê nada | ⏳ falta (lista abaixo) |

### Fase B — como funciona

- `RlsInterceptor` (registrado como `APP_INTERCEPTOR`) abre um contexto
  `AsyncLocalStorage` com o `tenantId` do JWT **só** para os papéis que a
  aplicação já trava no tenant: `TENANT_ADMIN`, `MANAGER`, `FRANCHISEE`,
  `ATTENDANT` (`common/rls/rls-context.ts`). Papel travado sem tenant → contexto
  com tenant vazio → o banco não devolve nada (fail-closed).
- `rls-query-runner.patch.ts` faz toda query do TypeORM nesse contexto rodar com
  `set_config('app.bypass_rls','off',true)` + `set_config('app.current_tenant',$1,true)`
  (= `SET LOCAL`) **na mesma transação**: query avulsa vira
  `BEGIN → SET LOCAL → query → COMMIT`; transação da aplicação recebe o `SET LOCAL`
  logo após o `START TRANSACTION`. Nunca `SET` de sessão — com PgBouncer em
  `pool_mode=transaction` ele grudaria na conexão de servidor e vazaria para o
  request de outro usuário. A réplica de leitura faz o mesmo numa transação `READ ONLY`.
- Fora do contexto (Matriz, `CONTADOR`, `DRIVER`/`PASSENGER`, jobs BullMQ,
  WebSocket, rotas públicas) o comportamento é byte a byte o da Fase A.
- Interruptor de emergência sem deploy de código: `DB_RLS_ENFORCED=false`
  (padrão `true` no `docker-compose.gate6.yml`, o overlay de produção).

### Fase B — provas (2026-09-26, contra Postgres e API reais)

- **Banco, sem passar pela aplicação** (`scripts/audit/rls-fase-b/prova-banco.ts`,
  conectado como `techdriver_app`, **12/12**): na Fase A o papel vê 120 corridas e
  73 pagamentos de outra franquia; com o contexto que a API aplica, **0** — mesmo
  com a query sem filtro de `tenant_id` (bug de escopo simulado); `UPDATE` em linha
  de outra franquia afeta 0 linhas; `INSERT` com o tenant errado é recusado pela
  policy (`WITH CHECK`); após o `COMMIT` a conexão volta ao padrão.
- **Sem regressão de acesso legítimo** (`scripts/audit/rls-fase-b/regressao-http.mjs`):
  todas as 309 rotas `GET` sem parâmetro, como `TENANT_ADMIN` e como `MANAGER` de
  uma franquia real, capturadas com `DB_RLS_ENFORCED=true` e `=false` e comparadas
  status + corpo: **0 divergências atribuíveis ao RLS** (5 por papel, todas
  justificadas no próprio script: relógio, login do harness e janela móvel de 24 h
  do dashboard). Latência mediana com cache quente: 41→35 ms (`TENANT_ADMIN`),
  25→32 ms (`MANAGER`).
- **Harnesses ofensivos de isolamento** dos gates anteriores (Segurança, Gate Final,
  RH, Marketplace, Corporativo, Central de Suporte, Central Operacional Live)
  re-executados com o RLS ligado: **181/181** (`scripts/audit/rls-fase-b/evidencia-isolamento.md`).
- Achado lateral da varredura, pré-existente e corrigido à parte: 5 rotas públicas do
  autocadastro devolviam 500 sem `tenantId` (agora 400).

### O que falta para a Fase C

1. **Cobertura de tabelas** — só 10 das 152 tabelas com `tenant_id` têm policy
   (financeiras + `audit_logs` + `corridas`). Estender tabela a tabela, tratando
   `tenant_id IS NULL` (linhas de rede/catálogo global) caso a caso.
2. **Matriz declarar o bypass explicitamente** — hoje ela herda o `bypass_rls = on`
   do papel; após o corte, o interceptor precisa aplicar `SET LOCAL app.bypass_rls = on`
   para `ADMIN_ROLES`, senão a Matriz fica cega.
3. **`CONTADOR`** — lê várias franquias por *grant* (portal multi-franquia): precisa
   de policy que consulte a tabela de grants, não de um único tenant.
4. **`DRIVER` / `PASSENGER`** — escopo por posse (o próprio perfil), não por tenant:
   policies próprias antes de entrarem no contexto.
5. **Caminhos sem request HTTP** — jobs BullMQ, gateways WebSocket, webhooks de
   gateway de pagamento e rotas públicas precisam declarar contexto (bypass
   explícito para jobs de rede; tenant para os demais).
6. **Observar antes de cortar** — registrar (log/métrica) toda query executada sem
   contexto por um período em produção; o corte só quando esse contador for zero
   fora dos caminhos que declaram bypass.
7. Só então: `ALTER ROLE techdriver_app RESET app.bypass_rls` (reversível com
   `ALTER ROLE ... SET app.bypass_rls = on`).
