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
# ─────────────────────────────────────────────────────────────────────────────
set -e

WAL_ARCHIVE_DIR="${WAL_ARCHIVE_DIR:-/var/lib/postgresql/wal_archive}"
SRC_PATH="$1"
WAL_NAME="$2"

mkdir -p "$WAL_ARCHIVE_DIR"

# nunca sobrescrever um segmento já arquivado (regra do PITR)
if [ -f "$WAL_ARCHIVE_DIR/$WAL_NAME" ]; then
  # se o conteúdo for idêntico, ok; se for diferente, aborta (exit != 0)
  if cmp -s "$SRC_PATH" "$WAL_ARCHIVE_DIR/$WAL_NAME"; then
    exit 0
  fi
  echo "td-archive-wal: $WAL_NAME já existe com conteúdo diferente — abortando" >&2
  exit 1
fi

cp "$SRC_PATH" "$WAL_ARCHIVE_DIR/$WAL_NAME.tmp"
sync "$WAL_ARCHIVE_DIR/$WAL_NAME.tmp" 2>/dev/null || true
mv "$WAL_ARCHIVE_DIR/$WAL_NAME.tmp" "$WAL_ARCHIVE_DIR/$WAL_NAME"
exit 0
