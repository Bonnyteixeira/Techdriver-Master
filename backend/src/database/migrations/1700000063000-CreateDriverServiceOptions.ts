import { MigrationInterface, QueryRunner } from 'typeorm';

// Etapa 05 do wizard de autocadastro (app mobile) — Serviços Personalizados.
// Vínculo N:N entre motoristas e o catálogo já existente `custom_services`
// (criado pela franquia no Painel Master, módulo Serviços Personalizados —
// ver 1700000018000-CreateCustomServicesTables). Não recriamos o catálogo:
// só o vínculo motorista <-> serviço.
export class CreateDriverServiceOptions1700000063000 implements MigrationInterface {
  name = 'CreateDriverServiceOptions1700000063000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE driver_service_options (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id          UUID NOT NULL,
        driver_id          UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        service_option_id  UUID NOT NULL REFERENCES custom_services(id) ON DELETE CASCADE,
        active             BOOLEAN NOT NULL DEFAULT true,
        created_at         TIMESTAMP NOT NULL DEFAULT now(),
        updated_at         TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_driver_service_options_driver_service UNIQUE (driver_id, service_option_id)
      );
      CREATE INDEX IDX_driver_service_options_tenant_id ON driver_service_options (tenant_id);
      CREATE INDEX IDX_driver_service_options_driver_id ON driver_service_options (driver_id);
      CREATE INDEX IDX_driver_service_options_service_option_id ON driver_service_options (service_option_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS driver_service_options;`);
  }
}
