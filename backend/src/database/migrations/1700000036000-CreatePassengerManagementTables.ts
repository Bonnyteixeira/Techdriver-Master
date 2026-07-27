import { MigrationInterface, QueryRunner } from 'typeorm';

// Fecha os últimos pontos mock do módulo Passageiros: disciplina (advertência/
// suspensão/bloqueio, mesmo padrão de driver_disciplinary_actions) e cupons
// concedidos manualmente a um passageiro específico (distinto do código
// genérico em `cupons`). Aprovações de cadastro e Configurações não precisaram
// de tabela nova — a primeira deriva do `Passageiro.status` real, a segunda usa
// `settings` (mesmo mecanismo já real de Plataforma & Integrações/Motoristas).
export class CreatePassengerManagementTables1700000036000 implements MigrationInterface {
  name = 'CreatePassengerManagementTables1700000036000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE passenger_disciplinary_actions_tipo_enum AS ENUM ('ADVERTENCIA','SUSPENSAO','BLOQUEIO_PERMANENTE');
      CREATE TABLE passenger_disciplinary_actions (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        passageiro_id UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        tipo          passenger_disciplinary_actions_tipo_enum NOT NULL,
        motivo        VARCHAR(500) NOT NULL,
        observacoes   VARCHAR(1000),
        data_inicial  TIMESTAMP NOT NULL DEFAULT now(),
        data_final    TIMESTAMP,
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_passenger_disciplinary_actions_tenant_id ON passenger_disciplinary_actions (tenant_id);
      CREATE INDEX IDX_passenger_disciplinary_actions_passageiro_id ON passenger_disciplinary_actions (passageiro_id);

      CREATE TYPE cupons_vinculados_status_enum AS ENUM ('DISPONIVEL','UTILIZADO','EXPIRADO');
      CREATE TABLE cupons_vinculados (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id        UUID NOT NULL,
        passageiro_id    UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        cupom_id         UUID NOT NULL REFERENCES cupons(id) ON DELETE CASCADE,
        status           cupons_vinculados_status_enum NOT NULL DEFAULT 'DISPONIVEL',
        data_utilizacao  TIMESTAMP,
        created_at       TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_cupons_vinculados_tenant_id ON cupons_vinculados (tenant_id);
      CREATE INDEX IDX_cupons_vinculados_passageiro_id ON cupons_vinculados (passageiro_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS cupons_vinculados;
      DROP TYPE IF EXISTS cupons_vinculados_status_enum;
      DROP TABLE IF EXISTS passenger_disciplinary_actions;
      DROP TYPE IF EXISTS passenger_disciplinary_actions_tipo_enum;
    `);
  }
}
