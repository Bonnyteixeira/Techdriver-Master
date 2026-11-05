import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  F2-12 — tarifa dinâmica por DEMANDA. Uma regra de tarifa dinâmica da
//  franquia pode exigir um índice mínimo de demanda para valer:
//  pedidos aguardando motorista nos últimos 15 min ÷ motoristas ONLINE
//  disponíveis no tenant. NULL = a regra não depende de demanda (todas as
//  regras existentes continuam como estavam).
// ─────────────────────────────────────────────────────────────────────────────

export class TarifaDinamicaPorDemanda1700000233000 implements MigrationInterface {
  name = 'TarifaDinamicaPorDemanda1700000233000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "dynamic_fare_rules" ADD COLUMN IF NOT EXISTS "demanda_minima" numeric(6,2) NULL`);
    await qr.query(`
      ALTER TABLE "dynamic_fare_rules"
        ADD CONSTRAINT "CHK_dynamic_fare_rules_demanda_minima" CHECK ("demanda_minima" IS NULL OR "demanda_minima" > 0)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "dynamic_fare_rules" DROP CONSTRAINT IF EXISTS "CHK_dynamic_fare_rules_demanda_minima"`);
    await qr.query(`ALTER TABLE "dynamic_fare_rules" DROP COLUMN IF EXISTS "demanda_minima"`);
  }
}
