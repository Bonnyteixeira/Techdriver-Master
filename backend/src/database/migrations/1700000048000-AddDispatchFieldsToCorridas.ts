import { MigrationInterface, QueryRunner } from 'typeorm';

// Ativação do Dispatch Engine (fase de hardening — auditoria encontrou que
// CorridasService.create() nunca chamava DispatchService, ou seja, a Central
// de Despacho era só uma tela de configuração sem nenhum efeito real). Estas
// duas colunas registram o resultado real do matching pra cada corrida:
// `metodo_despacho` (qual dos 6 métodos foi de fato aplicado) e
// `motoristas_convocados` (quem foi convocado — 1 motorista pros métodos
// determinísticos, N para Oferta Aberta/Leilão). Ambas nullable: uma corrida
// criada sem nenhum motorista com ping recente (realidade de hoje, sem app
// mobile) fica sem convocados, e continua podendo ser atribuída manualmente
// pelo atendimento, como já funcionava antes desta mudança.
export class AddDispatchFieldsToCorridas1700000048000 implements MigrationInterface {
  name = 'AddDispatchFieldsToCorridas1700000048000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "metodo_despacho" varchar NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "motoristas_convocados" jsonb NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "motoristas_convocados"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "metodo_despacho"`);
  }
}
