import { MigrationInterface, QueryRunner } from 'typeorm';

// Fecha o último ponto mock do módulo Pagamentos: BOLETO passa a ser um
// PaymentMethod real (Asaas billingType BOLETO, AsaasService já suportava,
// só nunca tinha sido exposto) — a tela de Boletos deixa de ser ilustrativa.
export class AddBoletoToPayments1700000037000 implements MigrationInterface {
  name = 'AddBoletoToPayments1700000037000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TYPE payments_method_enum ADD VALUE IF NOT EXISTS 'BOLETO';
    `);
    await qr.query(`
      ALTER TABLE payments ADD COLUMN boleto_url VARCHAR(500);
      ALTER TABLE payments ADD COLUMN boleto_linha_digitavel VARCHAR(200);
      ALTER TABLE payments ADD COLUMN boleto_vencimento DATE;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE payments DROP COLUMN IF EXISTS boleto_vencimento;
      ALTER TABLE payments DROP COLUMN IF EXISTS boleto_linha_digitavel;
      ALTER TABLE payments DROP COLUMN IF EXISTS boleto_url;
    `);
    // Postgres não suporta remover um valor de enum diretamente — deixar o
    // valor BOLETO no tipo é inofensivo em caso de rollback (mesmo padrão
    // aceito em migrations anteriores deste projeto pra ADD VALUE).
  }
}
