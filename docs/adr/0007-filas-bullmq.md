# ADR-0007 — Jobs em filas BullMQ/Redis

- **Status**: Aceito · **Decidido**: 2026-08 (royalties) e estendido a cada gate · **Registrado**: 2026-09-25

## Contexto

Trabalho fora da requisição (royalties mensais, campanhas agendadas, corridas
agendadas, rollups de analytics, expansão de raio do despacho, retenção de anexos)
começou em `setTimeout`/cron em processo. Isso **morre no restart** (deploy
rolling reinicia réplicas o tempo todo) e **roda N vezes** com N réplicas.

## Decisão

BullMQ sobre o Redis já existente, com 9 filas declaradas em
`backend/src/queue/queue.module.ts`. Regras:

- Job repetível para varreduras de calendário (royalties, promoções automáticas,
  retenção) — o Redis coordena, só uma réplica executa.
- Job **por entidade** com `delay` quando o trabalho é de uma entidade só (follow-up
  de despacho de cada corrida — ADR-0008).
- Histórico limitado: sucesso 24 h/1 000, falha 7 d/500.
- Health check degrada só com falha **recente** (janela `HEALTH_BULLMQ_FAILED_WINDOW_MS`,
  1 h) — um incidente antigo resolvido não pode deixar o health vermelho para
  sempre e mascarar uma falha nova.

## Consequências

- ✅ Jobs sobrevivem a restart/deploy e escalam com réplicas sem duplicar.
- ⚠️ Redis vira dependência de disponibilidade para jobs (não para requisições
  síncronas). Redis tem AOF (`--appendonly yes`) e senha obrigatória.
