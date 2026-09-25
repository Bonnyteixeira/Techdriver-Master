# Contribuindo com o TechDriver

Obrigado por contribuir. Este guia é curto de propósito: as regras abaixo existem
porque cada uma já custou um bug real em produção ou em auditoria.

## Ambiente

Ver [README.md](README.md#rodar-localmente). Resumo: Docker Desktop + Node 20,
`docker compose up -d`, `npm run migration:run` e `npm run seed` no backend.
Windows: o `.gitattributes` força LF em `*.sh`/Dockerfile — não desligue isso
(com CRLF os containers entram em loop de restart).

## Fluxo

1. Branch a partir de `main`: `feat/…`, `fix/…`, `docs/…`.
2. **Commits atômicos** em [Conventional Commits](https://www.conventionalcommits.org/),
   em português: `fix(corridas): aceite duplicado sob concorrência`. O corpo diz
   **por quê** e **como foi provado**.
3. PR com: o que mudou, como testar, evidência (saída de teste, harness, print).
4. CI verde (lint, `tsc`, Jest, build de backend e frontend) é obrigatório.

## Regras que não se negociam

**Multi-tenant** — toda consulta operacional filtra por `tenant_id`. Papel de
franquia é travado no `tenantId` do JWT; use `resolveTenantScope` /
`assertTenantAccess` / `resolveScope`, nunca o tenant vindo do corpo/query.
Toda rota nova precisa de `@Roles(...)` — `rbac-coverage.spec.ts` falha sem isso.
Escrita com `TENANT_ADMIN` sempre lista `MASTER_ADMIN` também. ([ADR-0001](docs/adr/0001-multi-tenancy-schema-compartilhado.md), [ADR-0002](docs/adr/0002-governanca-tres-camadas.md))

**Banco** — `@Column` novo ou alterado = migration no **mesmo** commit.
`synchronize` nunca. Prefira migrations aditivas. ([ADR-0010](docs/adr/0010-migrations-only.md))

**Identidade** — quem age é sempre o `sub` do JWT. Nunca aceite `userId`,
`motoristaId` ou `tenantId` do corpo para decidir *quem* está agindo.

**Segredos** — nenhum segredo no código, em teste, em fixture ou em mensagem de
commit. Token/código persistido = hash ([ADR-0003](docs/adr/0003-hash-de-tokens-em-repouso.md)).
Dado pessoal novo = entrada em `backend/src/lgpd/lgpd-data-map.ts` ([ADR-0013](docs/adr/0013-lgpd-mapa-unico.md)).

**Concorrência** — "verifica e depois grava" em dois passos é bug esperando carga.
Use `UPDATE … WHERE <estado esperado>` e confira `affected`, ou transação com
`SELECT … FOR UPDATE` ([ADR-0008](docs/adr/0008-motor-de-despacho.md)).

**Scripts de auditoria** — todo script que cria contas começa com
`import '../_guard/assert-not-production.cjs';` ([ADR-0016](docs/adr/0016-trava-anti-producao-em-scripts.md)).

## Testes

- Unitário/serviço no Jest ao lado do código (`*.spec.ts`). Rode do diretório
  `backend/` (`npm test`); o `npx jest` da raiz do monorepo não é o runner certo.
- Mudou regra de segurança, concorrência ou isolamento? Prove também contra
  Postgres e API **reais** (harness em `backend/scripts/audit/<módulo>/`). Mock não
  prova ausência de condição de corrida.
- Não rode harness de carga ao mesmo tempo que a suíte completa do Jest (disputam o pool do banco).

## Definição de pronto

- [ ] Critério de aceite atendido e testado (unitário + real quando aplicável)
- [ ] Lint, `tsc`, testes e build passando
- [ ] Migration incluída (se mudou entidade)
- [ ] Sem segredo, sem PII em log/auditoria além do necessário
- [ ] Documentação/ADR atualizados se a mudança altera uma decisão estrutural
- [ ] `CHANGELOG.md` atualizado na seção *Não lançado*

## Segurança

Vulnerabilidade **não** vai em issue pública — ver [SECURITY.md](SECURITY.md).
