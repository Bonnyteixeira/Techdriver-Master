# Architecture Decision Records

Cada ADR registra **uma** decisão estrutural: o contexto, o que foi decidido, o
que foi descartado e o preço que se paga por ela. As decisões abaixo foram
tomadas ao longo das auditorias de 2026-08 e 2026-09 e registradas
retroativamente em 2026-09-25 a partir do código e dos relatórios de gate.

Novo ADR: copie o modelo de qualquer um, numere em sequência, status `Proposto`
até ser implementado. ADR aceito não é editado — é **substituído** por outro que
o referencia.

| # | Decisão | Status |
|---|---|---|
| [0001](0001-multi-tenancy-schema-compartilhado.md) | Multi-tenancy com schema compartilhado + `tenant_id` + RLS (não schema-per-tenant) | Aceito |
| [0002](0002-governanca-tres-camadas.md) | Governança Matriz × Franqueado em três camadas independentes | Aceito |
| [0003](0003-hash-de-tokens-em-repouso.md) | Tokens e códigos em repouso sempre como hash | Aceito |
| [0004](0004-senhas-argon2id.md) | Senhas com Argon2id e limitador de concorrência | Aceito |
| [0005](0005-rate-limit-em-camadas.md) | Rate limit em camadas: por usuário, por rota, lockout e cota no banco | Aceito |
| [0006](0006-auditoria-imutavel-hash-chain.md) | Trilha de auditoria imutável com hash-chain no Postgres | Aceito |
| [0007](0007-filas-bullmq.md) | Jobs em filas BullMQ/Redis, nunca timer em processo | Aceito |
| [0008](0008-motor-de-despacho.md) | Despacho por job de follow-up por corrida + aceite atômico | Aceito |
| [0009](0009-replica-leitura-pool-dedicado.md) | Réplica de leitura com pool dedicado, não o `replication` do TypeORM | Aceito |
| [0010](0010-migrations-only.md) | Schema só por migrations (`synchronize: false` em tudo) | Aceito |
| [0011](0011-menor-privilegio-banco.md) | API conecta com papel de menor privilégio; DDL só no deploy | Aceito |
| [0012](0012-backup-pitr-offsite.md) | Backup físico + WAL (PITR) + offsite cifrado no cliente | Aceito |
| [0013](0013-lgpd-mapa-unico.md) | LGPD dirigida por um mapa único de dados pessoais | Aceito |
| [0014](0014-pinning-de-ca.md) | Certificate pinning de CA, não do certificado folha | Aceito |
| [0015](0015-segredos-de-producao.md) | Boot recusa segredo fraco/publicado; segredos geridos por ferramenta versionada | Aceito |
| [0016](0016-trava-anti-producao-em-scripts.md) | Todo script que cria contas aborta fora de ambiente local | Aceito |
