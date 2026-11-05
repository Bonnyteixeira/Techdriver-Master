import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-078 — agendamento pelo passageiro (app), com preço travado.
//
//  `corrida_cotacoes.agendado_para`: a cotação de um agendamento é calculada
//  para o horário agendado (a tarifa dinâmica olha esse horário, não "agora") e
//  só serve para agendar aquele horário — nunca para uma corrida imediata.
//
//  `corridas_agendadas`: o agendamento do app guarda o que a corrida real vai
//  precisar quando o scheduler disparar — coordenadas e paradas (cobertura,
//  despacho e rota), categoria (id), forma de pagamento, cupom e o preço
//  travado da cotação (`valor_cotado`), que a corrida disparada herda. Tudo
//  NULL nos agendamentos antigos do painel (só texto de origem/destino) — o
//  disparo deles segue como antes. RLS da tabela (posse do passageiro) já
//  existe desde 1700000181000.
// ─────────────────────────────────────────────────────────────────────────────

export class AgendamentoPeloPassageiro1700000231000 implements MigrationInterface {
  name = 'AgendamentoPeloPassageiro1700000231000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corrida_cotacoes" ADD COLUMN IF NOT EXISTS "agendado_para" TIMESTAMPTZ NULL`);

    await qr.query(`
      ALTER TABLE "corridas_agendadas"
        ADD COLUMN IF NOT EXISTS "origem_lat" numeric(10,7) NULL,
        ADD COLUMN IF NOT EXISTS "origem_lng" numeric(10,7) NULL,
        ADD COLUMN IF NOT EXISTS "destino_lat" numeric(10,7) NULL,
        ADD COLUMN IF NOT EXISTS "destino_lng" numeric(10,7) NULL,
        ADD COLUMN IF NOT EXISTS "paradas" jsonb NULL,
        ADD COLUMN IF NOT EXISTS "categoria_id" uuid NULL,
        ADD COLUMN IF NOT EXISTS "pagamento_metodo" varchar(30) NULL,
        ADD COLUMN IF NOT EXISTS "cupom_codigo" varchar(30) NULL,
        ADD COLUMN IF NOT EXISTS "cotacao_id" uuid NULL,
        ADD COLUMN IF NOT EXISTS "valor_cotado" numeric(10,2) NULL,
        ADD COLUMN IF NOT EXISTS "agendado_para" TIMESTAMPTZ NULL
    `);
    await qr.query(`
      ALTER TABLE "corridas_agendadas"
        ADD CONSTRAINT "CHK_corridas_agendadas_valor_cotado" CHECK ("valor_cotado" IS NULL OR "valor_cotado" >= 0)
    `);
    await qr.query(`
      CREATE INDEX IF NOT EXISTS "IDX_corridas_agendadas_passageiro"
        ON "corridas_agendadas" ("tenant_id", "passageiro_id", "data")
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "IDX_corridas_agendadas_passageiro"`);
    await qr.query(`ALTER TABLE "corridas_agendadas" DROP CONSTRAINT IF EXISTS "CHK_corridas_agendadas_valor_cotado"`);
    await qr.query(`
      ALTER TABLE "corridas_agendadas"
        DROP COLUMN IF EXISTS "agendado_para",
        DROP COLUMN IF EXISTS "valor_cotado",
        DROP COLUMN IF EXISTS "cotacao_id",
        DROP COLUMN IF EXISTS "cupom_codigo",
        DROP COLUMN IF EXISTS "pagamento_metodo",
        DROP COLUMN IF EXISTS "categoria_id",
        DROP COLUMN IF EXISTS "paradas",
        DROP COLUMN IF EXISTS "destino_lng",
        DROP COLUMN IF EXISTS "destino_lat",
        DROP COLUMN IF EXISTS "origem_lng",
        DROP COLUMN IF EXISTS "origem_lat"
    `);
    await qr.query(`ALTER TABLE "corrida_cotacoes" DROP COLUMN IF EXISTS "agendado_para"`);
  }
}
