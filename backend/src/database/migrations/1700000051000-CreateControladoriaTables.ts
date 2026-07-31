import { MigrationInterface, QueryRunner } from 'typeorm';

// P8 (hardening) — módulo Controladoria: Centros de Custo e lançamentos
// manuais de Receitas/Despesas viviam só em localStorage (achado da
// auditoria). "Receitas/Despesas Automáticas" continuam sendo agregadas no
// frontend a partir de dados já reais de outros módulos — não fazem parte
// desta migration, porque nunca foram o problema.
export class CreateControladoriaTables1700000051000 implements MigrationInterface {
  name = 'CreateControladoriaTables1700000051000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE "controladoria_centros_custo" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL,
        "nome" varchar NOT NULL,
        "descricao" varchar,
        "responsavel" varchar,
        "created_at" TIMESTAMP NOT NULL DEFAULT now()
      );
    `);
    await qr.query(`CREATE INDEX "idx_controladoria_centros_custo_tenant" ON "controladoria_centros_custo" ("tenant_id");`);

    await qr.query(`CREATE TYPE "controladoria_lancamentos_tipo_enum" AS ENUM ('RECEITA', 'DESPESA');`);
    await qr.query(`CREATE TYPE "controladoria_lancamentos_forma_pagamento_enum" AS ENUM ('PIX', 'BOLETO', 'CARTAO', 'TRANSFERENCIA', 'DINHEIRO');`);
    await qr.query(`CREATE TYPE "controladoria_lancamentos_status_enum" AS ENUM ('PAGO', 'PENDENTE', 'VENCIDO', 'CANCELADO');`);
    await qr.query(`CREATE TYPE "controladoria_lancamentos_periodicidade_enum" AS ENUM ('MENSAL', 'SEMANAL', 'ANUAL');`);

    await qr.query(`
      CREATE TABLE "controladoria_lancamentos" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL,
        "tipo" "controladoria_lancamentos_tipo_enum" NOT NULL,
        "descricao" varchar NOT NULL,
        "categoria" varchar NOT NULL,
        "centro_custo_id" uuid,
        "valor" DECIMAL(12,2) NOT NULL,
        "data" date NOT NULL,
        "observacao" text,
        "fornecedor" varchar,
        "forma_pagamento" "controladoria_lancamentos_forma_pagamento_enum",
        "documento_fiscal" varchar,
        "competencia" date,
        "vencimento" date,
        "data_pagamento" date,
        "status" "controladoria_lancamentos_status_enum",
        "anexo_base64" text,
        "anexo_nome" varchar,
        "recorrente" boolean NOT NULL DEFAULT false,
        "periodicidade" "controladoria_lancamentos_periodicidade_enum",
        "created_at" TIMESTAMP NOT NULL DEFAULT now()
      );
    `);
    await qr.query(`CREATE INDEX "idx_controladoria_lancamentos_tenant" ON "controladoria_lancamentos" ("tenant_id");`);
    await qr.query(`CREATE INDEX "idx_controladoria_lancamentos_tipo" ON "controladoria_lancamentos" ("tipo");`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS "controladoria_lancamentos";`);
    await qr.query(`DROP TYPE IF EXISTS "controladoria_lancamentos_periodicidade_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "controladoria_lancamentos_status_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "controladoria_lancamentos_forma_pagamento_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "controladoria_lancamentos_tipo_enum";`);
    await qr.query(`DROP TABLE IF EXISTS "controladoria_centros_custo";`);
  }
}
