# ADR-0016 — Trava anti-produção em scripts de auditoria

- **Status**: Aceito · **Decidido**: 2026-09-24 · **Registrado**: 2026-09-25

## Contexto

As auditorias criam dezenas de contas de fixture com senha conhecida (inclusive
`MASTER_ADMIN`) para testar concorrência, IDOR e carga contra a API real. Rodar um
desses scripts por engano contra produção criaria administradores com senha
publicada no repositório.

## Decisão

`backend/scripts/audit/_guard/assert-not-production.cjs` é o **primeiro import** de
todo script que cria contas (52 na introdução; toda harness nova, como a varredura
LGPD, segue o padrão). Ele avalia o ambiente efetivo (variáveis + `.env`) antes de
qualquer conexão e aborta com `exit 78` se detectar produção ou host de banco/API
não-local. Seeds e reset de senha ficam fora de propósito (têm salvaguardas próprias).

## Consequências

- ✅ O pior erro operacional possível desses scripts vira uma mensagem de erro.
- ⚠️ Rodar auditoria contra staging remoto exige liberar explicitamente o host.
