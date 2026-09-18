import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Tarifas Dinâmicas — Achado 6. A tarifa dinâmica passou a ter um
// componente FIXO (R$) além do percentual. `tarifa_dinamica_multiplicador`
// guarda só o percentual; sem uma coluna pro fixo, uma reconciliação a nível
// de banco `tarifa_base × multiplicador` não bate com `valor_total` quando há
// componente fixo. Coluna registra esse valor (somado por fora do multiplicador,
// como pedágio/serviços).
export class GateCorridaDynamicFixedComponent1700000143000 implements MigrationInterface {
  name = 'GateCorridaDynamicFixedComponent1700000143000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS tarifa_dinamica_valor_fixo NUMERIC(10,2) NOT NULL DEFAULT 0`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS tarifa_dinamica_valor_fixo`);
  }
}
