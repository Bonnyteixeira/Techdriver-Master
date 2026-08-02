import { MigrationInterface, QueryRunner } from 'typeorm';

// Wizard de autocadastro salvava pixKey/pixKeyType mas descartava banco/
// agência/conta/tipo de conta — achado durante o desenho da tela de Análise
// de Cadastro (aba "Dados Bancários" não tinha o que exibir). Também
// adiciona o IP de onde o contrato foi aceito, pedido explicitamente na aba
// "Contrato" (auditoria/valor jurídico do aceite).
export class AddBankingAndContractIpToMotoristas1700000062000 implements MigrationInterface {
  name = 'AddBankingAndContractIpToMotoristas1700000062000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "bank" varchar NULL`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "agency" varchar NULL`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "account" varchar NULL`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "account_type" varchar NULL`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "contract_accepted_ip" varchar NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "contract_accepted_ip"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "account_type"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "account"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "agency"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "bank"`);
  }
}
