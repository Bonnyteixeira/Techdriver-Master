import { MigrationInterface, QueryRunner } from 'typeorm';

// Histórico do Passageiro — "excluir" uma corrida do histórico é sempre um
// soft-hide (nunca DELETE real): a corrida continua intacta pro financeiro,
// pros ganhos do motorista e pra auditoria, só some da listagem GET
// /corridas/minhas do PRÓPRIO passageiro (ver buildMinhasQueryPassageiro em
// corridas.service.ts). Coluna 1:1 na própria corrida (não uma tabela à
// parte) porque cada corrida só tem UM passageiro — nunca afeta a visão do
// motorista sobre a mesma corrida.
export class AddHiddenByPassengerAtToCorridas1700000100000 implements MigrationInterface {
  name = 'AddHiddenByPassengerAtToCorridas1700000100000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE corridas ADD COLUMN hidden_by_passenger_at TIMESTAMP NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE corridas DROP COLUMN IF EXISTS hidden_by_passenger_at;
    `);
  }
}
