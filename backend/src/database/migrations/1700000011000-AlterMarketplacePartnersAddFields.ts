import { MigrationInterface, QueryRunner } from 'typeorm';

// A tabela `marketplace_partners` foi criada em 1700000004000-CreateAdvancedTables
// com um formato mais simples (sem status/contact_email/deleted_at) do que a
// entidade `MarketplacePartner` atual já espera — a entidade evoluiu sem uma
// migration correspondente. Esta migration reconcilia os dois, de forma
// aditiva, e acrescenta os campos comerciais completos pedidos pelo módulo
// Marketplace (CNPJ, endereço, benefícios oferecidos).
const NOVAS_CATEGORIAS = [
  'PECAS_AUTOMOTIVAS', 'BENEFICIOS_MOTORISTA', // nomes que a entidade já usa e a tabela original não tinha
  'CONVENIO', 'SEGUROS', 'EDUCACAO', 'BENEFICIOS', 'GERAL', 'OUTRO',
];

export class AlterMarketplacePartnersAddFields1700000011000 implements MigrationInterface {
  name = 'AlterMarketplacePartnersAddFields1700000011000';

  async up(qr: QueryRunner): Promise<void> {
    // ALTER TYPE ... ADD VALUE não pode compartilhar transação com o uso do
    // valor novo — cada um roda como statement isolado.
    for (const valor of NOVAS_CATEGORIAS) {
      await qr.query(`ALTER TYPE "marketplace_partners_category_enum" ADD VALUE IF NOT EXISTS '${valor}';`);
    }

    await qr.query(`
      CREATE TYPE "marketplace_partners_status_enum" AS ENUM ('PENDENTE', 'ATIVO', 'SUSPENSO', 'ENCERRADO');

      ALTER TABLE marketplace_partners
        ADD COLUMN IF NOT EXISTS status                 "marketplace_partners_status_enum" NOT NULL DEFAULT 'PENDENTE',
        ADD COLUMN IF NOT EXISTS contact_email           VARCHAR(160) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS contact_phone           VARCHAR(20),
        ADD COLUMN IF NOT EXISTS deleted_at              TIMESTAMP,
        ADD COLUMN IF NOT EXISTS cnpj                    VARCHAR(20),
        ADD COLUMN IF NOT EXISTS razao_social            VARCHAR(160),
        ADD COLUMN IF NOT EXISTS inscricao_estadual      VARCHAR(30),
        ADD COLUMN IF NOT EXISTS responsavel             VARCHAR(120),
        ADD COLUMN IF NOT EXISTS ddd                     VARCHAR(3),
        ADD COLUMN IF NOT EXISTS whatsapp                VARCHAR(20),
        ADD COLUMN IF NOT EXISTS cep                     VARCHAR(9),
        ADD COLUMN IF NOT EXISTS endereco                VARCHAR(160),
        ADD COLUMN IF NOT EXISTS numero                  VARCHAR(20),
        ADD COLUMN IF NOT EXISTS complemento             VARCHAR(80),
        ADD COLUMN IF NOT EXISTS bairro                  VARCHAR(120),
        ADD COLUMN IF NOT EXISTS cidade                  VARCHAR(120),
        ADD COLUMN IF NOT EXISTS estado                  VARCHAR(2),
        ADD COLUMN IF NOT EXISTS beneficios              JSONB;

      UPDATE marketplace_partners SET status = 'ATIVO' WHERE is_active = true AND status = 'PENDENTE';

      CREATE INDEX IF NOT EXISTS idx_marketplace_partners_cidade ON marketplace_partners(cidade);
      CREATE INDEX IF NOT EXISTS idx_marketplace_partners_estado ON marketplace_partners(estado);
      CREATE INDEX IF NOT EXISTS idx_marketplace_partners_status ON marketplace_partners(status);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    // Os valores adicionados ao enum de categoria não podem ser removidos
    // pelo Postgres (sem DROP VALUE) — permanecem no tipo, inofensivos.
    await qr.query(`
      DROP INDEX IF EXISTS idx_marketplace_partners_status;
      DROP INDEX IF EXISTS idx_marketplace_partners_estado;
      DROP INDEX IF EXISTS idx_marketplace_partners_cidade;

      ALTER TABLE marketplace_partners
        DROP COLUMN IF EXISTS status,
        DROP COLUMN IF EXISTS contact_email,
        DROP COLUMN IF EXISTS contact_phone,
        DROP COLUMN IF EXISTS deleted_at,
        DROP COLUMN IF EXISTS cnpj,
        DROP COLUMN IF EXISTS razao_social,
        DROP COLUMN IF EXISTS inscricao_estadual,
        DROP COLUMN IF EXISTS responsavel,
        DROP COLUMN IF EXISTS ddd,
        DROP COLUMN IF EXISTS whatsapp,
        DROP COLUMN IF EXISTS cep,
        DROP COLUMN IF EXISTS endereco,
        DROP COLUMN IF EXISTS numero,
        DROP COLUMN IF EXISTS complemento,
        DROP COLUMN IF EXISTS bairro,
        DROP COLUMN IF EXISTS cidade,
        DROP COLUMN IF EXISTS estado,
        DROP COLUMN IF EXISTS beneficios;

      DROP TYPE IF EXISTS "marketplace_partners_status_enum";
    `);
  }
}
