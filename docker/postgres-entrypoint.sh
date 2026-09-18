#!/bin/sh
# ─────────────────────────────────────────────────────────────────────────────
#  TechDriver — entrypoint wrapper (Gate 8, F-02 WAL/PITR)
#
#  Achado real: o volume nomeado `wal_archive` é criado pelo Docker na
#  primeira montagem com dono root:root (0755). O processo do PostgreSQL
#  (e o `archive_command`, chamado pelo backend em nome do usuário do
#  servidor) roda como o usuário `postgres` (uid 70 na imagem alpine), que
#  não tem permissão de escrita nesse diretório — todo archive_command
#  falhava com "Permission denied", archived_count ficava travado em 0 e o
#  pg_wal crescia sem limite (chegou a 180GB / 11551 segmentos antes desta
#  correção, pois o Postgres nunca pode reciclar um segmento que ainda não
#  foi arquivado com sucesso).
#
#  Corrige o dono do volume a cada start do container — idempotente e
#  necessário porque um `docker volume rm` + recriação (ex.: em outra
#  máquina, ou depois de um `docker compose down -v`) recria o volume
#  como root:root de novo.
# ─────────────────────────────────────────────────────────────────────────────
set -e

mkdir -p /var/lib/postgresql/wal_archive
chown postgres:postgres /var/lib/postgresql/wal_archive

exec docker-entrypoint.sh "$@"
