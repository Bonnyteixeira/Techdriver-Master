import { MigrationInterface, QueryRunner } from 'typeorm';

// Finalização do ciclo operacional da corrida (Estados 03–10 do fluxo
// motorista): antes desta migration, `Corrida` só tinha timestamps pro
// embarque (aceito_at/arrival_zone_entered_at/ready_for_arrival_at, ver
// 1700000065000) — nada para o momento real da chegada (distinto da "zona"
// de 100m/50m), nada para a zona de chegada ao DESTINO (Estado 08), nada para
// tempo/taxa de espera (Estado 05) nem pedágio (Estado 06/09). `ride_events`
// é o log de auditoria operacional pedido explicitamente no prompt do
// usuário — toda transição de estado do ciclo passa a gravar uma linha aqui,
// além do broadcast via WebSocket (ver RideEventsService).
export class AddRideLifecycleFieldsAndRideEvents1700000067000 implements MigrationInterface {
  name = 'AddRideLifecycleFieldsAndRideEvents1700000067000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE corridas
        ADD COLUMN arrived_at TIMESTAMP,
        ADD COLUMN arrived_lat DECIMAL(10,7),
        ADD COLUMN arrived_lng DECIMAL(10,7),
        ADD COLUMN waiting_started_at TIMESTAMP,
        ADD COLUMN destino_zone_entered_at TIMESTAMP,
        ADD COLUMN destino_ready_at TIMESTAMP,
        ADD COLUMN taxa_espera DECIMAL(10,2),
        ADD COLUMN pedagios DECIMAL(10,2);
    `);

    // RN-CANCEL-006: "Cancelar por ausência" (Estado 05) é um motivo real e
    // distinto dos 5 já existentes — nenhum deles descreve corretamente
    // "passageiro não apareceu depois do motorista esperar o tempo
    // configurado". Mesmo cuidado já documentado em
    // 1700000046000-FixWalletTransactionsTypeEnumDrift: o enum Postgres
    // (corridas_cancelamento_motivo_enum) precisa ser alterado explicitamente,
    // adicionar o valor só na entity TypeScript não basta.
    await qr.query(`ALTER TYPE corridas_cancelamento_motivo_enum ADD VALUE IF NOT EXISTS 'PASSAGEIRO_AUSENTE';`);

    await qr.query(`
      CREATE TABLE ride_events (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        ride_id     UUID NOT NULL REFERENCES corridas(id) ON DELETE CASCADE,
        tenant_id   VARCHAR NOT NULL,
        event       VARCHAR NOT NULL,
        latitude    DECIMAL(10,7),
        longitude   DECIMAL(10,7),
        metadata    JSONB,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_ride_events_ride_id ON ride_events (ride_id);
      CREATE INDEX IDX_ride_events_tenant_id ON ride_events (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS ride_events;`);
    // Postgres não suporta DROP VALUE de enum (mesma limitação já documentada
    // em 1700000046000) — PASSAGEIRO_AUSENTE fica no tipo, inofensivo, sem down real.
    await qr.query(`
      ALTER TABLE corridas
        DROP COLUMN IF EXISTS arrived_at,
        DROP COLUMN IF EXISTS arrived_lat,
        DROP COLUMN IF EXISTS arrived_lng,
        DROP COLUMN IF EXISTS waiting_started_at,
        DROP COLUMN IF EXISTS destino_zone_entered_at,
        DROP COLUMN IF EXISTS destino_ready_at,
        DROP COLUMN IF EXISTS taxa_espera,
        DROP COLUMN IF EXISTS pedagios;
    `);
  }
}
