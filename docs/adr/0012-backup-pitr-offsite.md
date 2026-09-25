# ADR-0012 — Backup físico + WAL (PITR) + offsite cifrado

- **Status**: Aceito · **Decidido**: 2026-09 (Gate 6, C1–C4, fechamento 2026-09-25) · **Registrado**: 2026-09-25

## Contexto

Achados reais: um full interrompido deixou um dump truncado com nome de snapshot
válido; o restore PITR escolhia sempre o base mais recente (inclusive posterior ao
alvo); o container de backup ficou ~5 dias fora da stack sem ninguém notar; e toda
cópia vivia no mesmo servidor.

## Decisão

- **Diário**: `pg_basebackup` (PITR) + `pg_dump` (restauração seletiva), escritos
  como `inprogress_*` e **publicados por rename** só quando completos, com `.sha256`.
- **Contínuo**: WAL arquivado pelo Postgres; `td-backup.sh incremental` força e
  confere o arquivamento de hora em hora.
- **Semanal**: `verify` restaura o dump num banco descartável e compara contagens.
- **Vigilância**: `status` (idade do que foi publicado) de hora em hora e no fim de
  todo deploy; métricas + alertas `BackupAgentDown/FullStale/DumpStale/MetricsStale`.
- **Offsite** (`td-offsite.sh`): rclone para qualquer S3, **criptografado no cliente**
  (conteúdo e nomes) — sem senha de cripto o script se recusa; conferência
  `cryptcheck` pós-upload; `restore-test` baixa do bucket e valida sha256; alertas
  `BackupOffsiteStale/WalStale`. Bucket com object lock e chave sem Delete.

## Consequências

- ✅ RPO ≈ 1 h fora do servidor (WAL horário), ≈ 0 dentro; restauração ensaiável.
- ⚠️ As senhas do offsite são insubstituíveis: perdidas = backups offsite ilegíveis
  (guardadas em 2 lugares, doc/SEGREDOS_PRODUCAO.md).
- ⚠️ Arquivo de WAL cresce com a carga — retenção de 35 dias e alerta de disco.
