# ADR-0010 — Schema só por migrations

- **Status**: Aceito · **Decidido**: 2026-07-23 (saneamento do backend) · **Registrado**: 2026-09-25

## Contexto

O script de seeds abria o próprio DataSource com `synchronize: true`. Por meses, o
schema do banco local foi "consertado" silenciosamente pelo TypeORM e **divergiu**
das migrations — o que funcionava local quebraria num banco criado só por migrations
(produção). A reconciliação encontrou colunas faltando e enums divergentes.

## Decisão

- `synchronize: false` em **todo** lugar, inclusive seeds (`run-seeds.ts` reusa
  `typeorm.config.ts`).
- Toda mudança de `@Column` vem com a migration no **mesmo** commit.
- Migrations aditivas quando possível (ex.: `ALTER TYPE … ADD VALUE` para enum),
  rodadas no deploy pelo papel migrator (ADR-0011), depois de um backup.

## Consequências

- ✅ Banco de produção = banco de teste = migrations.
- ✅ A deriva que existia foi achada e corrigida (ex.: enum `wallet_transactions_type_enum`, migration `1700000046000`).
- ⚠️ Fluxo local um pouco mais lento (escrever a migration) — é o custo certo.
