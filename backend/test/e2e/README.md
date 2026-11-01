# Suíte e2e — fluxo de mobilidade

Testes contra a API **real** da stack Docker (não um Nest em memória):
`techdriver_backend` → PgBouncer → Postgres com RLS. JWT assinado localmente
com o `JWT_SECRET` do container (claims `sub, email, role, tenantId,
tokenVersion`; a `JwtStrategy` revalida usuário e tenant no banco).

```bash
cd backend
npm run test:e2e                 # = sh test/e2e/run-e2e.sh
sh test/e2e/run-e2e.sh -t Pix    # filtra cenário
```

- Config: `test/e2e/jest-e2e.config.ts` (arquivos `*.e2e-spec.ts`, 1 worker, timeout 30 s).
- Helpers: `test/e2e/helpers/api.ts` (`api()`, `mintarJwt()`, `comBanco()`, `buscarUsuarioAtivo()`).
- Fixtures via Postgres direto `127.0.0.1:5434` (papel migrator). O PgBouncer
  recusa conexões de script.
- O container roda o `dist/` da imagem: mudança de backend só aparece no e2e
  depois de `docker compose up -d --build backend`.
- Nunca rodar junto com a suíte unitária completa nem com testes de carga
  (contenção de pool).
