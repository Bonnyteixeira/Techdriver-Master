import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Enterprise Central de Despacho — Critério 3/5/14. O motor de despacho
// (DispatchService.resolve()) até aqui filtrava candidatos só pelo raio MÁXIMO
// configurado — sem nenhuma expansão progressiva real (raioInicialKm →
// incrementoKm → raioMaximoKm ao longo do tempo, como a tela de Raio de
// Atendimento sempre prometeu). O job de acompanhamento (DispatchFollowUp,
// ver corridas.module.ts/dispatch-followup.*) precisa persistir em qual raio
// a corrida está agora e quem já recusou a oferta, pra:
//   (a) saber quanto ainda pode expandir sem re-perguntar ao banco a cada tick
//       (raio_atual_km)
//   (b) honrar `reencaminharRecusadas=false` sem reconvocar quem já recusou
//       explicitamente (motoristas_recusaram) — sem isso, uma recusa explícita
//       do motorista era ignorada na onda de expansão seguinte.
export class GateDispatchEnterprise1700000147000 implements MigrationInterface {
  name = 'GateDispatchEnterprise1700000147000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS raio_atual_km DECIMAL(6,2) NULL`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS motoristas_recusaram JSONB NULL`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS dispatch_wave INTEGER NOT NULL DEFAULT 0`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS raio_atual_km`);
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS motoristas_recusaram`);
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS dispatch_wave`);
  }
}
