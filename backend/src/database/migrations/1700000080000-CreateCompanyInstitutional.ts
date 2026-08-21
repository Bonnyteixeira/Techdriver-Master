import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela "Sobre o TechDriver" (app do motorista) — conteúdo institucional
// administrado pelo Painel Master, nada fixo no aplicativo (BR-ABOUT-002/005).
//
// Três tabelas novas só. O que já existia foi reaproveitado, não duplicado:
// - Termos/Políticas/LGPD  -> juridico_documentos (tipo='TERMO', ativo=true),
//   já administrados em Jurídico & Contratos → Termos e Políticas;
// - Franquia/"Minha Operação" -> tenants (name/city/state/created_at);
// - Identidade visual      -> branding (Tenant.appName/logoUrl/cores).
//
// `tenant_id NULL` = padrão da Matriz válido pra rede inteira; franquia que
// quiser personalizar cria a própria linha e sobrepõe — mesmo desenho da
// tabela `settings`.
export class CreateCompanyInstitutional1700000080000 implements MigrationInterface {
  name = 'CreateCompanyInstitutional1700000080000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE company_social_network_enum AS ENUM
        ('INSTAGRAM', 'FACEBOOK', 'LINKEDIN', 'YOUTUBE', 'TIKTOK');

      CREATE TYPE app_platform_enum AS ENUM ('ANDROID', 'IOS');

      CREATE TABLE company_profile (
        id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id           UUID NULL,
        descricao           TEXT NULL,
        missao              TEXT NULL,
        tecnologia_itens    JSONB NULL,
        seguranca_itens     JSONB NULL,
        certificacoes       JSONB NULL,
        licenciamento_texto TEXT NULL,
        copyright_texto     TEXT NULL,
        contato_telefone    VARCHAR NULL,
        contato_whatsapp    VARCHAR NULL,
        contato_email       VARCHAR NULL,
        contato_website     VARCHAR NULL,
        created_at          TIMESTAMP NOT NULL DEFAULT now(),
        updated_at          TIMESTAMP NOT NULL DEFAULT now()
      );
      -- Índice único parcial: uma linha por franquia E uma única linha global.
      -- UNIQUE puro não serve — no Postgres, NULLs não conflitam entre si, o
      -- que permitiria várias linhas globais concorrentes.
      CREATE UNIQUE INDEX IDX_company_profile_tenant
        ON company_profile (tenant_id) WHERE tenant_id IS NOT NULL;
      CREATE UNIQUE INDEX IDX_company_profile_global
        ON company_profile ((tenant_id IS NULL)) WHERE tenant_id IS NULL;

      CREATE TABLE company_social_links (
        id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id  UUID NULL,
        rede       company_social_network_enum NOT NULL,
        url        VARCHAR NOT NULL,
        ativo      BOOLEAN NOT NULL DEFAULT true,
        ordem      INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IDX_company_social_tenant_rede
        ON company_social_links (tenant_id, rede) WHERE tenant_id IS NOT NULL;
      CREATE UNIQUE INDEX IDX_company_social_global_rede
        ON company_social_links (rede) WHERE tenant_id IS NULL;

      CREATE TABLE app_versions (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        plataforma      app_platform_enum NOT NULL,
        versao          VARCHAR NOT NULL,
        build           VARCHAR NOT NULL,
        data_lancamento DATE NOT NULL,
        notas           TEXT NULL,
        created_at      TIMESTAMP NOT NULL DEFAULT now(),
        updated_at      TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IDX_app_versions_unica
        ON app_versions (plataforma, versao, build);
    `);

    // Conteúdo institucional inicial da Matriz. Fica no banco (e não no app)
    // justamente para ser editável no Painel Master a partir daqui.
    await qr.query(`
      INSERT INTO company_profile (
        tenant_id, descricao, missao, tecnologia_itens, seguranca_itens,
        certificacoes, licenciamento_texto, copyright_texto
      ) VALUES (
        NULL,
        'Plataforma inteligente de mobilidade urbana desenvolvida para conectar passageiros, motoristas e operações de forma moderna, segura e eficiente.',
        'Transformar a mobilidade urbana através da tecnologia, proporcionando uma experiência segura, transparente e rentável para motoristas e passageiros.',
        $1::jsonb, $2::jsonb, $3::jsonb,
        'Plataforma licenciada e protegida por direitos autorais.',
        'Todos os direitos reservados.'
      );
    `, [
      JSON.stringify([
        { titulo: 'Aplicativo em tempo real', icone: 'realtime' },
        { titulo: 'Geolocalização inteligente', icone: 'location' },
        { titulo: 'Sistema multi-tenant', icone: 'network' },
        { titulo: 'Pagamentos digitais', icone: 'payment' },
        { titulo: 'Segurança operacional', icone: 'shield' },
        { titulo: 'Inteligência de dados', icone: 'insights' },
      ]),
      JSON.stringify([
        { titulo: 'Monitoramento em tempo real', icone: 'monitor' },
        { titulo: 'Central Operacional', icone: 'operations' },
        { titulo: 'Controle documental', icone: 'documents' },
        { titulo: 'Central SOS', icone: 'sos' },
        { titulo: 'Proteção de dados', icone: 'privacy' },
        { titulo: 'Auditoria completa', icone: 'audit' },
      ]),
      JSON.stringify([
        { titulo: 'LGPD', descricao: 'Tratamento de dados pessoais conforme a Lei 13.709/2018.' },
        { titulo: 'Segurança da Informação', descricao: 'Controles de acesso, criptografia em repouso e trilha de auditoria.' },
        { titulo: 'Boas Práticas Operacionais', descricao: 'Processos padronizados de operação e atendimento em toda a rede.' },
      ]),
    ]);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS app_versions;
      DROP TABLE IF EXISTS company_social_links;
      DROP TABLE IF EXISTS company_profile;
      DROP TYPE IF EXISTS app_platform_enum;
      DROP TYPE IF EXISTS company_social_network_enum;
    `);
  }
}
