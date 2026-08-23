import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela de Solicitar Corrida — registra o código de cupom validado
// (POST /cupons/validar) no momento do pedido. Só armazena; ainda NÃO é
// aplicado ao valor final em finalizar() (gap conhecido, documentado em
// CreateCorridaDto.cupomCodigo — mexer no cálculo de fechamento sem poder
// testar o ciclo completo de corrida ao vivo fica pra uma próxima passada).
export class AddCorridaCupomCodigo1700000089000 implements MigrationInterface {
  name = 'AddCorridaCupomCodigo1700000089000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas ADD COLUMN cupom_codigo VARCHAR;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS cupom_codigo;`);
  }
}
