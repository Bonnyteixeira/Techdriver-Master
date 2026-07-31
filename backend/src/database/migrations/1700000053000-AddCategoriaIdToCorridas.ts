import { MigrationInterface, QueryRunner } from 'typeorm';

// P7 (hardening — certificação nacional): auditoria encontrou que regras de
// Tarifa Dinâmica com aplicação ESPECIFICAS (por categoria) nunca tinham
// efeito real no fechamento de uma corrida — `Corrida` não guardava nenhum
// vínculo com `ServiceCategory`. Esta coluna fecha esse gap (ver
// DynamicFaresService.calcularAcrescimoTotal). Nullable + sem FK obrigatória:
// corridas legadas e fluxos que ainda não escolhem categoria continuam
// funcionando, só sem efeito de ESPECIFICAS.
export class AddCategoriaIdToCorridas1700000053000 implements MigrationInterface {
  name = 'AddCategoriaIdToCorridas1700000053000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "categoria_id" uuid NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "idx_corridas_categoria_id" ON "corridas" ("categoria_id")`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "idx_corridas_categoria_id"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "categoria_id"`);
  }
}
