import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  P0-08 / RN-053 — janela de busca contada do início do despacho e timer por
//  oferta (ver corridas/despacho-janela.ts). Três colunas novas em `corridas`:
//    • despacho_iniciado_at  — quando a corrida entrou em BUSCANDO_MOTORISTA
//      (timestamptz: o cálculo é feito no Postgres, nunca no Node);
//    • ofertas_enviadas_em   — motoristaId → epoch (s) da oferta, o timer de
//      cada convocado;
//    • motoristas_expiraram  — quem deixou a oferta vencer sem responder.
//  Corridas antigas ficam com NULL e caem no comportamento anterior
//  (created_at como início, sem timer individual).
// ─────────────────────────────────────────────────────────────────────────────
export class DespachoJanelaBusca1700000240000 implements MigrationInterface {
  name = 'DespachoJanelaBusca1700000240000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "despacho_iniciado_at" timestamptz NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "ofertas_enviadas_em" jsonb NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "motoristas_expiraram" jsonb NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "motoristas_expiraram"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "ofertas_enviadas_em"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "despacho_iniciado_at"`);
  }
}
