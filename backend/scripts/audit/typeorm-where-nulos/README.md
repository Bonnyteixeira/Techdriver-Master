# `where` com `undefined`/`null` — varredura de 500 do TypeORM 1.x

**Causa raiz** das 7 rotas com 500 achadas de raspão na auditoria de RLS (2026-09-30):
desde a atualização para o TypeORM 1.1 (`a87d91d`, 2026-07-24), um `undefined` ou
`null` dentro de `where` **lança erro** (`invalidWhereValuesBehavior` padrão =
`throw`). Antes era ignorado — e vários pontos do código contavam com isso
("`undefined` faz o TypeORM omitir o filtro"). Papéis sem franquia (Matriz,
contador de escritório global) têm `tenantId: null` no JWT, então caíam no 500.

Os specs não pegavam: `toHaveBeenCalledWith({ where: { tenantId: undefined } })`
é igual a `{ where: {} }` para o Jest. Os testes novos conferem as **chaves** do
`where` (`'tenantId' in where`).

**Decisão:** o padrão `throw` do TypeORM fica. `invalidWhereValuesBehavior:
{ undefined: 'ignore' }` faria um filtro de tenant ausente virar leitura da rede
inteira (fail-open). O filtro é omitido **explicitamente** só onde o escopo de
rede foi decidido (papel Matriz), e `null` continua falhando fechado.

## Scanners

```bash
cd backend
node scripts/audit/typeorm-where-nulos/scan-where.cjs     # valor de `where` que PODE ser undefined/null (checker estrito só p/ a análise)
node scripts/audit/typeorm-where-nulos/scan-jwt-null.cjs  # tenantId do JWT (null p/ Matriz) chegando onde não aceita null
```

## Resultado (2026-09-30, depois das correções)

| Scanner | Antes | Depois | Restantes |
|---|---|---|---|
| `scan-where` | 8 | 2 | `requester.sub` / `user.sub` — sempre presentes num JWT autenticado |
| `scan-jwt-null` | 18 | 15 | só tipo: inserts em `ai_logs`, `conversations`, `siem_events` (tenant_id **nulável**), `marketplace` (agora barrado antes por `scopeFor`), `passenger-wallet` (PASSENGER sempre tem tenant), seed |

Prova ao vivo (backend reconstruído, `DB_RLS_ENFORCED=true`): as 7 rotas + os
PATCH de `/branding` e `/i18n/locale` + `POST /tracking/location` sem `driverId`
respondem 200/400/403/404 corretos e o log do backend fica com **0** respostas 500.
Varredura HTTP completa dos 9 papéis: ver `rls-fase-c/` (captura de 2026-09-30).
