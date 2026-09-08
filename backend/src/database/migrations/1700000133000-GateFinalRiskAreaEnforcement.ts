import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE FINAL (Zero Ressalvas) — Segurança & Risco
//  Ressalva 01: as flags de `security_risk_areas.acoes` (bloquearCorridas,
//  exigirPin, exigirCodigoEmbarque, avisarMotorista, avisarPassageiro) eram
//  persistidas mas nunca lidas pelo fluxo de corridas. Estas colunas guardam
//  o resultado da avaliação da área de risco NO MOMENTO da criação da
//  corrida (nunca reavaliado depois — uma área editada/apagada no meio da
//  corrida não pode mudar o contrato já assumido com o passageiro/motorista).
//  Tudo aditivo, nullable/com default — nenhuma corrida existente muda de
//  comportamento.
// ─────────────────────────────────────────────────────────────────────────────
export class GateFinalRiskAreaEnforcement1700000133000 implements MigrationInterface {
  name = 'GateFinalRiskAreaEnforcement1700000133000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS area_risco_id uuid NULL`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS exige_pin_embarque boolean NOT NULL DEFAULT false`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS pin_embarque varchar(6) NULL`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS exige_codigo_embarque boolean NOT NULL DEFAULT false`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS codigo_embarque varchar(8) NULL`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS avisar_motorista boolean NOT NULL DEFAULT false`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS avisar_passageiro boolean NOT NULL DEFAULT false`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS alerta_motorista_enviado_em timestamp NULL`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS alerta_passageiro_enviado_em timestamp NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corridas_area_risco ON corridas (area_risco_id) WHERE area_risco_id IS NOT NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS idx_corridas_area_risco`);
    for (const c of [
      'alerta_passageiro_enviado_em', 'alerta_motorista_enviado_em', 'avisar_passageiro', 'avisar_motorista',
      'codigo_embarque', 'exige_codigo_embarque', 'pin_embarque', 'exige_pin_embarque', 'area_risco_id',
    ]) {
      await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS ${c}`);
    }
  }
}
