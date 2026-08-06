import { MigrationInterface, QueryRunner } from 'typeorm';

// Split 2 — Card de Oferta de Corrida. Guarda quais Serviços Personalizados
// (custom_services, já existente) o passageiro pediu numa corrida — usado
// pelo DispatchService (matchDriverServices) pra só convocar motoristas que
// possuem TODOS os serviços solicitados, e pelo card do motorista pra exibir
// o carrossel de adicionais.
export class AddServiceOptionIdsToCorridas1700000064000 implements MigrationInterface {
  name = 'AddServiceOptionIdsToCorridas1700000064000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas ADD COLUMN service_option_ids JSONB;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS service_option_ids;`);
  }
}
