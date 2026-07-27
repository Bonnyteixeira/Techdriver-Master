import { MigrationInterface, QueryRunner } from 'typeorm';

// Fecha os últimos pontos mock do módulo Corridas: agendamento (disparado por
// CorridasAgendadasSchedulerService quando data+hora chega — vira uma Corrida
// real) e disputas/ocorrências vinculadas a uma corrida real. Configurações
// não precisou de tabela nova — usa `settings`, mesmo mecanismo já real de
// Motoristas/Passageiros/Pagamentos.
export class CreateCorridasAgendadasEOcorrenciasTables1700000038000 implements MigrationInterface {
  name = 'CreateCorridasAgendadasEOcorrenciasTables1700000038000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE corridas_agendadas_status_enum AS ENUM ('AGENDADA','CONFIRMADA','EM_EXECUCAO','FINALIZADA','CANCELADA');
      CREATE TABLE corridas_agendadas (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        passageiro_id UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        data          DATE NOT NULL,
        hora          VARCHAR(5) NOT NULL,
        origem        VARCHAR(500) NOT NULL,
        destino       VARCHAR(500) NOT NULL,
        categoria     VARCHAR(100),
        status        corridas_agendadas_status_enum NOT NULL DEFAULT 'AGENDADA',
        motorista_id  UUID REFERENCES motoristas(id) ON DELETE SET NULL,
        corrida_id    UUID REFERENCES corridas(id) ON DELETE SET NULL,
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corridas_agendadas_tenant_id ON corridas_agendadas (tenant_id);
      CREATE INDEX IDX_corridas_agendadas_status ON corridas_agendadas (status);

      CREATE TYPE ocorrencias_tipo_enum AS ENUM ('RECLAMACAO','COBRANCA_INDEVIDA','ROTA_DIVERGENTE','COMPORTAMENTO_INADEQUADO','OBJETO_PERDIDO','PROBLEMA_OPERACIONAL');
      CREATE TYPE ocorrencias_status_enum AS ENUM ('ABERTA','EM_ANALISE','RESOLVIDA','ENCERRADA');
      CREATE TABLE ocorrencias (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NOT NULL,
        corrida_id  UUID NOT NULL REFERENCES corridas(id) ON DELETE CASCADE,
        tipo        ocorrencias_tipo_enum NOT NULL,
        descricao   TEXT NOT NULL,
        anexos      JSONB,
        status      ocorrencias_status_enum NOT NULL DEFAULT 'ABERTA',
        created_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_ocorrencias_tenant_id ON ocorrencias (tenant_id);
      CREATE INDEX IDX_ocorrencias_corrida_id ON ocorrencias (corrida_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS ocorrencias;
      DROP TYPE IF EXISTS ocorrencias_status_enum;
      DROP TYPE IF EXISTS ocorrencias_tipo_enum;
      DROP TABLE IF EXISTS corridas_agendadas;
      DROP TYPE IF EXISTS corridas_agendadas_status_enum;
    `);
  }
}
