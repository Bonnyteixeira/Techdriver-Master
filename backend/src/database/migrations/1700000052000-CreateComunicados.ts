import { MigrationInterface, QueryRunner } from 'typeorm';

// P8 (hardening) — Central de Comunicação: "Comunicados oficiais" era uma
// tela de CRUD completa que aparentava produção real mas nunca persistia no
// servidor (localStorage). `tenant_id` NULL = comunicado de rede (Matriz),
// mesmo padrão de HelpContent/DispatchSettings.
export class CreateComunicados1700000052000 implements MigrationInterface {
  name = 'CreateComunicados1700000052000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE "comunicados_categoria_enum" AS ENUM (
        'Atualizações', 'Operações', 'Financeiro', 'Marketing', 'Tecnologia', 'Treinamentos', 'Expansão'
      );
    `);
    await qr.query(`
      CREATE TABLE "comunicados" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid,
        "titulo" varchar NOT NULL,
        "categoria" "comunicados_categoria_enum" NOT NULL,
        "descricao" text NOT NULL,
        "imagem_url" varchar,
        "anexo_url" text,
        "anexo_nome" varchar,
        "autor_id" uuid NOT NULL,
        "autor_nome" varchar NOT NULL,
        "data_publicacao" TIMESTAMP NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now()
      );
    `);
    await qr.query(`CREATE INDEX "idx_comunicados_tenant" ON "comunicados" ("tenant_id");`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS "comunicados";`);
    await qr.query(`DROP TYPE IF EXISTS "comunicados_categoria_enum";`);
  }
}
