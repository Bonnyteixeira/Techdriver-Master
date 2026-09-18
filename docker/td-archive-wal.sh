#!/bin/sh
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — archive_command (F-02, PITR)
#  Chamado pelo PostgreSQL para cada segmento de WAL fechado.
#    $1 = %p  caminho do arquivo de WAL a arquivar
#    $2 = %f  nome do arquivo
#
#  Copia o segmento para o volume de arquivo de WAL. Em produção real, este
#  script é substituído por `pgbackrest archive-push %p` ou `wal-g wal-push %p`
#  empurrando para S3/R2 com object-lock — a interface (exit 0 = arquivado)
#  é a mesma, então nada mais na stack precisa mudar.
#
#  OPERAÇÃO ZERO PENDÊNCIAS (achado A-1, 2026-09-12) — causa raiz encontrada:
#  este cluster já sofreu múltiplos restarts abruptos (chaos-testing via
#  SIGKILL, ver doc/ROADMAP.md). Numa recuperação de crash, o Postgres pode
#  reescrever em pg_wal/ um segmento cujo conteúdo ANTERIOR já havia sido
#  arquivado com sucesso antes da queda — mesma timeline, mesmo nome de
#  arquivo, conteúdo diferente. É uma consequência esperada de crash
#  recovery, não corrupção do lado do arquivo.
#
#  A versão antiga deste script abortava (exit 1) nesse caso — o que é
#  CORRETO no sentido de nunca sobrescrever silenciosamente (isso
#  corromperia a cadeia de PITR pra quem restaurar com a cópia antiga), mas
#  tinha um defeito grave: o Postgres reinsiste no MESMO segmento
#  indefinidamente antes de avançar, então um único conflito travava TODO o
#  arquivamento futuro para sempre (foi exatamente o que aconteceu: 12h+
#  parado, archived_count preso em 0, failed_count subindo sem parar).
#
#  Nova política: colocar a cópia NOVA em quarentena (preserva as duas
#  versões, nada é perdido) e retornar exit 0 — o pipeline segue adiante
#  para os próximos segmentos. Um conflito isolado vira um item de
#  investigação forense; deixa de ser um apagão total de PITR.
# ─────────────────────────────────────────────────────────────────────────────
set -e

WAL_ARCHIVE_DIR="${WAL_ARCHIVE_DIR:-/var/lib/postgresql/wal_archive}"
QUARANTINE_DIR="$WAL_ARCHIVE_DIR/_conflicts"
SRC_PATH="$1"
WAL_NAME="$2"

mkdir -p "$WAL_ARCHIVE_DIR"

DEST="$WAL_ARCHIVE_DIR/$WAL_NAME"

if [ -f "$DEST" ]; then
  if cmp -s "$SRC_PATH" "$DEST"; then
    exit 0
  fi

  mkdir -p "$QUARANTINE_DIR"
  TS="$(date -u +%Y%m%dT%H%M%SZ)"
  QFILE="$QUARANTINE_DIR/${WAL_NAME}.conflict-${TS}"
  cp "$SRC_PATH" "$QFILE"
  sync "$QFILE" 2>/dev/null || true

  echo "td-archive-wal: CONFLITO em $WAL_NAME (mesma timeline, conteúdo diferente do já arquivado) — cópia nova preservada em quarentena: $QFILE. Cópia original em $DEST mantida intocada. Pipeline de arquivamento SEGUE (não trava)." >&2

  # marca pro exporter/alerta detectar sem depender de parsear log
  date -u +%Y-%m-%dT%H:%M:%SZ > "$WAL_ARCHIVE_DIR/.last_conflict"
  echo "$WAL_NAME" >> "$WAL_ARCHIVE_DIR/.last_conflict"

  if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
    # imagem postgres:16-alpine não tem curl — busybox wget cobre o mesmo caso
    wget -q -O /dev/null \
      --header='Content-Type: application/json' \
      --post-data="{\"text\":\"🟡 [TechDriver] WAL $WAL_NAME em conflito de conteúdo — colocado em quarentena, arquivamento seguiu normalmente. Investigar $QFILE.\"}" \
      "$ALERT_WEBHOOK_URL" >/dev/null 2>&1 || true
  fi

  exit 0
fi

cp "$SRC_PATH" "$DEST.tmp"
sync "$DEST.tmp" 2>/dev/null || true
mv "$DEST.tmp" "$DEST"
exit 0
