import { MigrationInterface, QueryRunner } from 'typeorm';

// Central SOS do motorista (app mobile) — sobre a infra de Segurança/Risco
// já existente (security_panic_events/security_occurrences, ambas de antes
// desta migration): contatos de emergência são exclusivos do motorista
// (BR-SOS-006), dicas de Central de Segurança são editoriais (Painel Master,
// BR-SOS-009, mesmo espírito de help_articles), e telefone/whatsapp da
// central + limite de contatos entram em security_rules (1 linha por tenant,
// já editável em Segurança & Risco → Regras).
export class CreateSosStructures1700000077000 implements MigrationInterface {
  name = 'CreateSosStructures1700000077000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE security_rules ADD COLUMN sos_telefone_central VARCHAR NULL;
      ALTER TABLE security_rules ADD COLUMN sos_whatsapp_central VARCHAR NULL;
      ALTER TABLE security_rules ADD COLUMN sos_max_contatos_emergencia INTEGER NOT NULL DEFAULT 5;

      CREATE TABLE driver_emergency_contacts (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        motorista_id  UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        nome          VARCHAR NOT NULL,
        parentesco    VARCHAR NOT NULL,
        telefone      VARCHAR NOT NULL,
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_driver_emergency_contacts_motorista ON driver_emergency_contacts (motorista_id);

      CREATE TABLE security_tips (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NULL,
        titulo      VARCHAR NOT NULL,
        conteudo    TEXT NOT NULL,
        categoria   VARCHAR NOT NULL DEFAULT 'DICA',
        ordem       INTEGER NOT NULL DEFAULT 0,
        ativo       BOOLEAN NOT NULL DEFAULT true,
        created_at  TIMESTAMP NOT NULL DEFAULT now(),
        updated_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_security_tips_tenant ON security_tips (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS security_tips;
      DROP TABLE IF EXISTS driver_emergency_contacts;
      ALTER TABLE security_rules DROP COLUMN IF EXISTS sos_max_contatos_emergencia;
      ALTER TABLE security_rules DROP COLUMN IF EXISTS sos_whatsapp_central;
      ALTER TABLE security_rules DROP COLUMN IF EXISTS sos_telefone_central;
    `);
  }
}
