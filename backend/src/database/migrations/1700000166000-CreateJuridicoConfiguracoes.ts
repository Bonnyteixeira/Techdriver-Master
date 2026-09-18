import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// /juridico-contratos/configuracoes existia só em localStorage do navegador
// (não persiste entre dispositivos/usuários, sem RBAC, sem multi-tenant real,
// e `calcularStatusVencimento()` nunca lia de volta o que a tela salvava —
// os toggles de alerta não tinham nenhum efeito real). Uma linha por tenant,
// com defaults idênticos aos já usados pelo protótipo local (não muda
// comportamento de quem nunca configurou nada).
export class CreateJuridicoConfiguracoes1700000166000 implements MigrationInterface {
  name = 'CreateJuridicoConfiguracoes1700000166000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE juridico_configuracoes (
        id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id                 UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
        alerta_90_dias            BOOLEAN NOT NULL DEFAULT true,
        alerta_60_dias            BOOLEAN NOT NULL DEFAULT true,
        alerta_30_dias            BOOLEAN NOT NULL DEFAULT true,
        alerta_15_dias            BOOLEAN NOT NULL DEFAULT true,
        alerta_7_dias             BOOLEAN NOT NULL DEFAULT true,
        upload_tamanho_maximo_mb  INTEGER NOT NULL DEFAULT 10,
        upload_tipos_permitidos   VARCHAR NOT NULL DEFAULT 'PDF, JPG, PNG',
        retencao_arquivos_dias    INTEGER NOT NULL DEFAULT 1825,
        created_at                TIMESTAMP NOT NULL DEFAULT now(),
        updated_at                TIMESTAMP NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS juridico_configuracoes;`);
  }
}
