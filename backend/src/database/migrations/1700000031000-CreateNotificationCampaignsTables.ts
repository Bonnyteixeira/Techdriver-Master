import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Notificações — último item de admin-panel da Fase 3. 3 tabelas
// novas: notification_templates (biblioteca de mensagens reutilizáveis),
// notification_segments (públicos reutilizáveis) e notification_campaigns
// (envios/agendamentos/histórico, uma única tabela pras 3 telas do protótipo,
// diferenciadas por tipo_envio/status). "categorias" do protótipo antigo não
// entrou em notification_segments.criterios — nunca teve vínculo real com
// ServiceCategory em Motorista/Passageiro, seria campo fictício.
export class CreateNotificationCampaignsTables1700000031000 implements MigrationInterface {
  name = 'CreateNotificationCampaignsTables1700000031000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE notification_templates_categoria_enum AS ENUM ('Promoção','Campanha','Comunicado','Aviso Operacional','Atualização do Sistema');
      CREATE TABLE notification_templates (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id    UUID,
        nome         VARCHAR(160) NOT NULL,
        categoria    notification_templates_categoria_enum NOT NULL DEFAULT 'Comunicado',
        titulo       VARCHAR(65) NOT NULL,
        mensagem     VARCHAR(240) NOT NULL,
        imagem       TEXT,
        imagem_nome  VARCHAR(255),
        created_at   TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_notification_templates_tenant_id ON notification_templates (tenant_id);

      CREATE TABLE notification_segments (
        id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id  UUID,
        nome       VARCHAR(160) NOT NULL,
        descricao  TEXT,
        criterios  JSONB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_notification_segments_tenant_id ON notification_segments (tenant_id);

      CREATE TYPE notification_campaigns_tipo_envio_enum AS ENUM ('AGORA','AGENDADO');
      CREATE TYPE notification_campaigns_destinatario_tipo_enum AS ENUM ('TODOS_USUARIOS','TODOS_MOTORISTAS','TODOS_PASSAGEIROS','MOTORISTAS','PASSAGEIROS','SEGMENTACAO_PERSONALIZADA');
      CREATE TYPE notification_campaigns_status_enum AS ENUM ('AGENDADA','EM_PROCESSAMENTO','CONCLUIDA','CANCELADA');
      CREATE TABLE notification_campaigns (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id          UUID,
        titulo             VARCHAR(65) NOT NULL,
        mensagem           VARCHAR(240) NOT NULL,
        imagem             TEXT,
        imagem_nome        VARCHAR(255),
        url_destino        VARCHAR(500),
        tipo_envio         notification_campaigns_tipo_envio_enum NOT NULL,
        data_agendada      DATE,
        hora_agendada      VARCHAR(5),
        destinatario_tipo  notification_campaigns_destinatario_tipo_enum NOT NULL,
        segmentacao_nome   VARCHAR(160),
        criterios          JSONB,
        status             notification_campaigns_status_enum NOT NULL DEFAULT 'AGENDADA',
        destinatarios_count INTEGER NOT NULL DEFAULT 0,
        entregues_count    INTEGER NOT NULL DEFAULT 0,
        abertos_count      INTEGER NOT NULL DEFAULT 0,
        falhas_count       INTEGER NOT NULL DEFAULT 0,
        created_at         TIMESTAMP NOT NULL DEFAULT now(),
        enviado_em         TIMESTAMP
      );
      CREATE INDEX IDX_notification_campaigns_tenant_id ON notification_campaigns (tenant_id);
      CREATE INDEX IDX_notification_campaigns_status ON notification_campaigns (status);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS notification_campaigns;
      DROP TYPE IF EXISTS notification_campaigns_status_enum;
      DROP TYPE IF EXISTS notification_campaigns_destinatario_tipo_enum;
      DROP TYPE IF EXISTS notification_campaigns_tipo_envio_enum;
      DROP TABLE IF EXISTS notification_segments;
      DROP TABLE IF EXISTS notification_templates;
      DROP TYPE IF EXISTS notification_templates_categoria_enum;
    `);
  }
}
