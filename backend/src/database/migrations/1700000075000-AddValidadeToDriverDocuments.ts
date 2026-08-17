import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela "Informações do Veículo" (app mobile) — cada documento precisa poder
// exibir uma validade própria (BR-VEH, seção Documentos). DriverDocumentType
// já tinha o flag `controlarVencimento` sinalizando essa intenção, mas
// DriverDocument nunca ganhou a coluna correspondente — nula pra todo
// documento já existente (nunca fica com data inventada).
export class AddValidadeToDriverDocuments1700000075000 implements MigrationInterface {
  name = 'AddValidadeToDriverDocuments1700000075000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE driver_documents ADD COLUMN validade DATE NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE driver_documents DROP COLUMN IF EXISTS validade;`);
  }
}
