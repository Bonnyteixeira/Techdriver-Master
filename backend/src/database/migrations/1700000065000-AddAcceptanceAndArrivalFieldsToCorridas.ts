import { MigrationInterface, QueryRunner } from 'typeorm';

// Card 02 — Corrida Aceita. `aceito_lat`/`aceito_lng`: posição real do motorista
// no momento do aceite (best-effort, enviada pelo app junto de PATCH
// /corridas/:id/aceitar). `arrival_zone_entered_at`/`ready_for_arrival_at`:
// preparação para o Card 03 (detecção de chegada em 100m/50m do embarque,
// calculada em TrackingService.updateLocation) — preenchidos, mas ainda sem
// nenhuma tela consumindo, por pedido explícito do escopo desta etapa.
export class AddAcceptanceAndArrivalFieldsToCorridas1700000065000 implements MigrationInterface {
  name = 'AddAcceptanceAndArrivalFieldsToCorridas1700000065000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE corridas
        ADD COLUMN aceito_lat DECIMAL(10,7),
        ADD COLUMN aceito_lng DECIMAL(10,7),
        ADD COLUMN arrival_zone_entered_at TIMESTAMP,
        ADD COLUMN ready_for_arrival_at TIMESTAMP;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE corridas
        DROP COLUMN IF EXISTS aceito_lat,
        DROP COLUMN IF EXISTS aceito_lng,
        DROP COLUMN IF EXISTS arrival_zone_entered_at,
        DROP COLUMN IF EXISTS ready_for_arrival_at;
    `);
  }
}
