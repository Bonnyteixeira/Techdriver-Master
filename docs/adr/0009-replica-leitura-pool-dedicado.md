# ADR-0009 — Réplica de leitura com pool dedicado

- **Status**: Aceito · **Decidido**: 2026-09 (Analytics Gate 12.1) · **Registrado**: 2026-09-25

## Contexto

Consultas de analytics e mapa de calor sobre centenas de milhares de corridas
competiam com o tráfego transacional no primário. O caminho óbvio — o
`replication` do TypeORM — roteia **todo** `repository.find` para a réplica:
com poucos segundos de lag, leituras logo após uma escrita (autenticação,
aceite de corrida) viam dado velho e geravam 401/400 espúrios.

## Decisão

`common/database/read-replica.service.ts`: um **pool separado** apontando para
`DB_REPLICA_HOST`, usado **explicitamente** só pelas consultas pesadas e tolerantes
a atraso. Health da réplica e lag (`DB_REPLICA_MAX_LAG_S`, padrão 10 s) são
checados; réplica atrasada ou fora → a consulta volta ao primário.

## Consequências

- ✅ Nenhuma leitura transacional vai para a réplica por acidente.
- ✅ Ganho de 20–50× medido nos painéis analíticos (com snapshots e cache).
- ⚠️ Quem escreve uma consulta nova precisa escolher conscientemente onde ela roda.
