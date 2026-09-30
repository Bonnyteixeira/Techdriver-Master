# RLS Fase C — harnesses ofensivos de isolamento com as 152 tabelas protegidas

**Quando**: 2026-09-30 · **Stack**: `docker-compose.yml` + `docker-compose.backup-observability.yml`,
backend com `DB_RLS_ENFORCED=true` (conferido por `docker exec … printenv`), Lotes 0–7 aplicados.

Os mesmos 7 harnesses ofensivos da Fase B (`../rls-fase-b/evidencia-isolamento.md`), re-executados
contra a API real. Diferente da regressão HTTP (só `GET`), eles exercitam **escrita**: IDOR,
`tenantId` forjado em query/corpo, escalada de papel, revogação.

| Harness | Resultado |
|---|---|
| `gate-security/ofensivo.ts` | 15/15 |
| `gate-final-enterprise/ofensivo.ts` | 14/14 |
| `gate-hr/ofensivo.ts` | 48/48 ¹ |
| `gate9/ofensivo.ts` (Marketplace) | 40/40 |
| `gate8/ofensivo.ts` (Corporativo) | 39/39 ¹ |
| `central-suporte/tenant-escape.mjs` | 11/11 |
| `central-operacional-live/fase2-3-multitenant-idor.mjs` | 16/16 |
| `gate72/b2b-e2e.ts` (Portal Contábil, aceite de convite) | 32/32 |
| `gate72/ofensivo.ts` (Portal Contábil) | 17/17 |
| **Total** | **232/232** |

¹ **Mudança de comportamento esperada, não regressão.** Com `hr_employees`, `hr_departments` e
`corporate_companies` sob RLS, a linha da franquia A não existe para o contexto da franquia B: o
serviço não a encontra e a negação passa de **403 para 404** (7 asserções do RH, 2 do
Corporativo) — o que também deixa de revelar que o recurso existe. As asserções passaram a aceitar
403 ou 404 e ganharam a prova que faltava: conferir no banco que o registro de A continua
existindo e intacto depois dos ataques de B (+1 asserção em cada harness).

Uma execução do `gate-hr` teve 1 falha intermitente (troca de senha do funcionário de B) — o
harness faz muitos logins e esbarra no limite por IP, como ele próprio documenta; a execução
seguinte, com diagnóstico ligado, passou inteira (48/48).

O `gate72/b2b-e2e.ts` apaga, no cleanup, o cenário demo do Portal Contábil; restaurado com
`gate73/seed-portal.ts` antes da regressão HTTP do Lote 5.
