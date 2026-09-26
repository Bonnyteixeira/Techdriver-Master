# RLS Fase B — harnesses de isolamento multi-tenant com o RLS ligado

**Quando**: 2026-09-26 · **Stack**: `docker-compose.yml` + `docker-compose.gate6.yml`
(2 réplicas do backend atrás do PgBouncer), `DB_RLS_ENFORCED=true` conferido em
cada réplica antes de cada harness (`docker exec … printenv`).

Os harnesses ofensivos dos gates anteriores, re-executados **sem alteração de
lógica** contra a API real. Todos cobrem leitura/escrita cross-tenant (IDOR,
`tenantId` forjado em query/corpo, escalada para escopo de rede).

| Harness | Resultado |
|---|---|
| `gate-security/ofensivo.ts` | 15/15 |
| `gate-final-enterprise/ofensivo.ts` | 14/14 |
| `gate-hr/ofensivo.ts` | 47/47 ¹ |
| `gate9/ofensivo.ts` (Marketplace) | 40/40 |
| `gate8/ofensivo.ts` (Corporativo) | 38/38 |
| `central-suporte/tenant-escape.mjs` | 11/11 |
| `central-operacional-live/fase2-3-multitenant-idor.mjs` | 16/16 |
| **Total** | **181/181** |

¹ Na 1ª execução deu 46/47: a asserção de LGPD procurava `data.funcionarioRH`,
formato de export que deixou de existir em `6ebc22d` (2026-09-25, mapa único de
dados pessoais — o pacote agora traz uma seção por tabela em `secoes[]`). Não é
efeito do RLS: o export devolvia 201 com a seção `hr_employees`. Asserção
atualizada para o formato atual (mesmo critério: o CPF do cadastro de RH sai no
pacote) e o harness inteiro re-executado: 47/47.

Os `DELETE FROM audit_logs … negado` que aparecem no cleanup de `gate8`/`gate9`
são esperados: a trilha de auditoria é imutável (ADR-0006).

Log bruto (`isolamento-com-rls.log`) não versionado — contém hashes de senha
das contas de fixture.
