import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Segurança/Risco — quinto e último dos domínios que o Analytics
// precisava mas não tinham entidade própria (fase 3 do roadmap). 8 tabelas
// independentes entre si (sem FK cruzada, mesmo espírito de Marketing/
// Corporativo/Marketplace): ocorrências, incidentes, overlay de
// monitoramento de risco, fraudes, bloqueios, botões de pânico, áreas de
// risco e regras de segurança por tenant. A auditoria do módulo passa a
// usar AuditLogsService real (audit_logs, resource: 'security') em vez de
// uma tabela própria.
export class CreateSecurityTables1700000022000 implements MigrationInterface {
  name = 'CreateSecurityTables1700000022000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE security_occurrences_tipo_enum AS ENUM ('ASSALTO','TENTATIVA_ASSALTO','AMEACA','AGRESSAO','ACIDENTE','FURTO','ROUBO','DANO_VEICULO','PROBLEMA_PASSAGEIRO','PROBLEMA_MOTORISTA','FRAUDE','OUTROS');
      CREATE TYPE security_occurrences_status_enum AS ENUM ('ABERTA','EM_ANALISE','EM_TRATATIVA','RESOLVIDA','ARQUIVADA');
      CREATE TABLE security_occurrences (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NOT NULL,
        numero            VARCHAR(40) NOT NULL,
        tipo              security_occurrences_tipo_enum NOT NULL,
        data              DATE NOT NULL,
        hora              VARCHAR(5) NOT NULL,
        cidade            VARCHAR(120),
        bairro            VARCHAR(120),
        endereco          VARCHAR(200),
        corrida_id        UUID,
        motorista_id      UUID,
        passageiro_id     UUID,
        categoria_corrida VARCHAR(80),
        lat               DECIMAL(10,6),
        lng               DECIMAL(10,6),
        resumo            VARCHAR(200),
        descricao         TEXT,
        providencias      TEXT,
        observacoes       TEXT,
        anexos            JSONB NOT NULL DEFAULT '{"fotos":[],"audios":[],"documentos":[],"boletimOcorrencia":null,"videos":[]}',
        status            security_occurrences_status_enum NOT NULL DEFAULT 'ABERTA',
        created_at        TIMESTAMP NOT NULL DEFAULT now(),
        updated_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_security_occurrences_tenant_id ON security_occurrences (tenant_id);

      CREATE TYPE security_risk_level_enum AS ENUM ('BAIXO','MEDIO','ALTO','CRITICO');

      CREATE TYPE security_incidents_etapa_enum AS ENUM ('REGISTRO','ANALISE','INVESTIGACAO','CONCLUSAO','ARQUIVAMENTO');
      CREATE TABLE security_incidents (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        titulo         VARCHAR(200) NOT NULL,
        ocorrencia_id  UUID,
        classificacao  security_risk_level_enum NOT NULL,
        etapa          security_incidents_etapa_enum NOT NULL DEFAULT 'REGISTRO',
        descricao      TEXT,
        responsavel    VARCHAR(160),
        created_at     TIMESTAMP NOT NULL DEFAULT now(),
        updated_at     TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_security_incidents_tenant_id ON security_incidents (tenant_id);

      CREATE TYPE security_risk_target_enum AS ENUM ('MOTORISTA','PASSAGEIRO','VEICULO');
      CREATE TABLE security_risk_overlays (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        alvo_tipo     security_risk_target_enum NOT NULL,
        alvo_id       UUID NOT NULL,
        monitorando   BOOLEAN NOT NULL DEFAULT false,
        observacoes   TEXT,
        atualizado_em TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_security_risk_overlays_alvo UNIQUE (tenant_id, alvo_tipo, alvo_id)
      );
      CREATE INDEX IDX_security_risk_overlays_tenant_id ON security_risk_overlays (tenant_id);

      CREATE TYPE security_frauds_tipo_enum AS ENUM ('DOCUMENTOS_DUPLICADOS','CNH_DUPLICADA','CONTAS_DUPLICADAS','PIX_SUSPEITO','CORRIDA_SUSPEITA','PAGAMENTO_SUSPEITO','CUPOM_INDEVIDO','FRAUDE_OPERACIONAL');
      CREATE TYPE security_frauds_status_enum AS ENUM ('ABERTA','EM_ANALISE','CONFIRMADA','DESCARTADA');
      CREATE TYPE security_frauds_alvo_tipo_enum AS ENUM ('MOTORISTA','PASSAGEIRO','VEICULO','OPERACIONAL');
      CREATE TABLE security_frauds (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id    UUID NOT NULL,
        tipo         security_frauds_tipo_enum NOT NULL,
        nivel_risco  security_risk_level_enum NOT NULL,
        status       security_frauds_status_enum NOT NULL DEFAULT 'ABERTA',
        alvo_tipo    security_frauds_alvo_tipo_enum NOT NULL,
        alvo_id      UUID,
        alvo_nome    VARCHAR(160),
        descricao    TEXT,
        detectado_em TIMESTAMP NOT NULL,
        created_at   TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_security_frauds_tenant_id ON security_frauds (tenant_id);

      CREATE TYPE security_blocks_alvo_tipo_enum AS ENUM ('MOTORISTA','PASSAGEIRO','VEICULO','CATEGORIA','USUARIO_INTERNO');
      CREATE TYPE security_blocks_motivo_enum AS ENUM ('FRAUDE','SEGURANCA','DOCUMENTACAO','INADIMPLENCIA','OCORRENCIA_GRAVE','DECISAO_ADMINISTRATIVA');
      CREATE TABLE security_blocks (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        alvo_tipo     security_blocks_alvo_tipo_enum NOT NULL,
        alvo_id       UUID NOT NULL,
        alvo_nome     VARCHAR(160),
        motivo        security_blocks_motivo_enum NOT NULL,
        observacoes   TEXT,
        ativo         BOOLEAN NOT NULL DEFAULT true,
        criado_por    VARCHAR(160),
        criado_em     TIMESTAMP NOT NULL DEFAULT now(),
        encerrado_em  TIMESTAMP
      );
      CREATE INDEX IDX_security_blocks_tenant_id ON security_blocks (tenant_id);

      CREATE TYPE security_panic_status_enum AS ENUM ('ATIVO','RECONHECIDO','ENCERRADO');
      CREATE TABLE security_panic_events (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id        UUID NOT NULL,
        motorista_id     UUID NOT NULL,
        motorista_nome   VARCHAR(160),
        corrida_id       UUID,
        lat              DECIMAL(10,6) NOT NULL,
        lng              DECIMAL(10,6) NOT NULL,
        data_hora        TIMESTAMP NOT NULL DEFAULT now(),
        status           security_panic_status_enum NOT NULL DEFAULT 'ATIVO',
        observacoes      TEXT,
        reconhecido_por  VARCHAR(160),
        reconhecido_em   TIMESTAMP
      );
      CREATE INDEX IDX_security_panic_events_tenant_id ON security_panic_events (tenant_id);

      CREATE TABLE security_risk_areas (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NOT NULL,
        nome        VARCHAR(160) NOT NULL,
        cidade      VARCHAR(120),
        estado      VARCHAR(2),
        bairro      VARCHAR(120),
        descricao   TEXT,
        nivel       security_risk_level_enum NOT NULL,
        centro_lat  DECIMAL(10,6) NOT NULL,
        centro_lng  DECIMAL(10,6) NOT NULL,
        raio_metros INT NOT NULL,
        acoes       JSONB NOT NULL DEFAULT '{"avisarMotorista":true,"avisarPassageiro":true,"exigirPin":false,"exigirCodigoEmbarque":false,"exigirConfirmacaoExtra":false,"bloquearCorridas":false,"monitorarAutomaticamente":true}',
        ativo       BOOLEAN NOT NULL DEFAULT true,
        created_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_security_risk_areas_tenant_id ON security_risk_areas (tenant_id);

      CREATE TABLE security_rules (
        id                          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id                   UUID NOT NULL UNIQUE,
        exigir_selfie_motorista     BOOLEAN NOT NULL DEFAULT true,
        exigir_selfie_passageiro    BOOLEAN NOT NULL DEFAULT false,
        pin_embarque                BOOLEAN NOT NULL DEFAULT true,
        pin_desembarque             BOOLEAN NOT NULL DEFAULT false,
        codigo_seguranca            BOOLEAN NOT NULL DEFAULT false,
        limite_corridas_noturnas    BOOLEAN NOT NULL DEFAULT false,
        monitoramento_automatico    BOOLEAN NOT NULL DEFAULT true,
        alerta_area_risco           BOOLEAN NOT NULL DEFAULT true,
        bloqueio_automatico_fraude  BOOLEAN NOT NULL DEFAULT false
      );
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS security_rules;
      DROP TABLE IF EXISTS security_risk_areas;
      DROP TABLE IF EXISTS security_panic_events;
      DROP TYPE IF EXISTS security_panic_status_enum;
      DROP TABLE IF EXISTS security_blocks;
      DROP TYPE IF EXISTS security_blocks_motivo_enum;
      DROP TYPE IF EXISTS security_blocks_alvo_tipo_enum;
      DROP TABLE IF EXISTS security_frauds;
      DROP TYPE IF EXISTS security_frauds_alvo_tipo_enum;
      DROP TYPE IF EXISTS security_frauds_status_enum;
      DROP TYPE IF EXISTS security_frauds_tipo_enum;
      DROP TABLE IF EXISTS security_risk_overlays;
      DROP TYPE IF EXISTS security_risk_target_enum;
      DROP TABLE IF EXISTS security_incidents;
      DROP TYPE IF EXISTS security_incidents_etapa_enum;
      DROP TYPE IF EXISTS security_risk_level_enum;
      DROP TABLE IF EXISTS security_occurrences;
      DROP TYPE IF EXISTS security_occurrences_status_enum;
      DROP TYPE IF EXISTS security_occurrences_tipo_enum;
    `);
  }
}
