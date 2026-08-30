import { MigrationInterface, QueryRunner } from 'typeorm';

// Certificação de produção (Financeiro — fechamento Go-Live, achado real):
// solicitarComoMotorista() sempre aceitou um pixKey opcional informado pelo
// próprio motorista, com prioridade sobre a chave Principal cadastrada em
// Formas de Recebimento — uma sessão comprometida podia redirecionar um saque
// de dinheiro real pra uma chave nunca cadastrada na plataforma, sem nenhum
// sinal disso pro admin que aprova. Coluna aditiva, default false — nenhum
// saque já existente é afetado.
export class AddPixKeyDivergenteToWithdrawalRequests1700000119000 implements MigrationInterface {
  name = 'AddPixKeyDivergenteToWithdrawalRequests1700000119000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE withdrawal_requests
        ADD COLUMN IF NOT EXISTS pix_key_divergente boolean NOT NULL DEFAULT false
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE withdrawal_requests DROP COLUMN IF EXISTS pix_key_divergente`);
  }
}
