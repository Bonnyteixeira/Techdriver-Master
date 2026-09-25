# ADR-0001 — Multi-tenancy com schema compartilhado + `tenant_id` + RLS

- **Status**: Aceito · **Decidido**: início do projeto (2025-11); RLS em 2026-09 (Gate 6) · **Registrado**: 2026-09-25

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
- 🔜 Concluir as fases B/C do RLS (hoje instalado mas inerte) antes de escalar a
  rede para dezenas de franqueados.
