# ADR-0006 — Trilha de auditoria imutável com hash-chain

- **Status**: Aceito · **Decidido**: 2026-09 (Gate 6, F-05) · **Registrado**: 2026-09-25

## Contexto

`audit_logs` era uma tabela comum: o próprio papel da aplicação podia apagar ou
editar registros — e um invasor com acesso à API (ou um operador mal-intencionado)
apagaria o rastro junto. Para uma plataforma financeira, com repasses, saques e
dados pessoais, a trilha precisa ter valor probatório.

## Decisão

Na migration `Gate6LeastPrivilegeAndImmutableAudit`:

- `seq BIGSERIAL` + **hash-chain SHA-256** (pgcrypto): cada linha guarda o hash do
  seu conteúdo + o hash da anterior.
- Triggers que **bloqueiam UPDATE, DELETE e TRUNCATE**; `REVOKE` de escrita
  destrutiva do papel `techdriver_app`.
- `audit_logs_verify_chain()` revalida a cadeia inteira; roda no deploy (falha o
  deploy se quebrada) e no job diário de retenção (alerta se quebrada).

## Consequências

- ✅ Adulteração é detectável; apagar é impossível sem o papel migrator.
- ⚠️ Dado pessoal gravado em `audit_logs` não pode ser anonimizado — por isso é
  retido por base legal (LGPD art. 37 + Marco Civil art. 15) e a aplicação evita
  gravar PII em `metadata` (ver ADR-0013).
- ⚠️ Crescimento contínuo — a retenção **arquiva**, nunca poda `audit_logs`.
