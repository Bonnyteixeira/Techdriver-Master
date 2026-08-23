import { MigrationInterface, QueryRunner } from 'typeorm';

// Onboarding completo do passageiro (6 etapas, app mobile) — três peças que
// faltavam: (1) contato de emergência, espelhando driver_emergency_contacts
// (BR-PASS-008); (2) granularidade de endereço em `passageiros`, hoje só um
// campo `address` livre — sem número/complemento/bairro não dá pra
// autopreencher via CEP como o motorista já faz; (3) `document_type` em
// `consent_records`, pra registrar os documentos do wizard (Termos de Uso,
// Política de Privacidade, LGPD, Regras de Uso, Marketing) separadamente em
// vez de um único aceite genérico (BR-PASS-009) — linhas existentes (só a
// chamada de PassageirosService.create() até aqui) ficam com o valor antigo
// 'TERMOS_GERAL', sem quebrar a leitura.
export class AddPassengerOnboardingStructures1700000086000 implements MigrationInterface {
  name = 'AddPassengerOnboardingStructures1700000086000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE passenger_emergency_contacts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        passageiro_id UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        nome VARCHAR NOT NULL,
        parentesco VARCHAR NOT NULL,
        telefone VARCHAR NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_passenger_emergency_contacts_passageiro_id ON passenger_emergency_contacts(passageiro_id);

      ALTER TABLE passageiros ADD COLUMN address_number VARCHAR;
      ALTER TABLE passageiros ADD COLUMN address_complement VARCHAR;
      ALTER TABLE passageiros ADD COLUMN neighborhood VARCHAR;

      ALTER TABLE consent_records ADD COLUMN document_type VARCHAR NOT NULL DEFAULT 'TERMOS_GERAL';
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS passenger_emergency_contacts;
      ALTER TABLE passageiros DROP COLUMN IF EXISTS address_number;
      ALTER TABLE passageiros DROP COLUMN IF EXISTS address_complement;
      ALTER TABLE passageiros DROP COLUMN IF EXISTS neighborhood;
      ALTER TABLE consent_records DROP COLUMN IF EXISTS document_type;
    `);
  }
}
