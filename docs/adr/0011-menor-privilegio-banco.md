# ADR-0011 — Menor privilégio no banco

- **Status**: Aceito · **Decidido**: 2026-09 (Gate 6, F-04) · **Registrado**: 2026-09-25

## Contexto

A API conectava como o dono do banco. Qualquer SQL injection ou bug grave virava
`DROP TABLE`, `ALTER`, desligar triggers de auditoria ou ler qualquer coisa.

## Decisão

- Papel **`techdriver_app`** (LOGIN, sem SUPERUSER): só `SELECT/INSERT/UPDATE/DELETE`
  nas tabelas e `USAGE` nas sequences; `ALTER DEFAULT PRIVILEGES` cobre tabelas
  futuras. É com ele que as réplicas da API conectam (via PgBouncer).
- Papel **`techdriver`** (migrator) só é usado no deploy para migrations.
- Escrita destrutiva em `audit_logs` revogada do papel da app (ADR-0006).
- Migration aborta se `APP_DB_PASSWORD` não estiver definida (não grava senha fraca no papel).

## Consequências

- ✅ Uma falha na API não altera schema nem apaga a trilha.
- ⚠️ Duas senhas de banco para gerir e rotacionar (doc/SEGREDOS_PRODUCAO.md).
