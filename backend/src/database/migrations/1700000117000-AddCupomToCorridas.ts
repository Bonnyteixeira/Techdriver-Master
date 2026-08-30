import { MigrationInterface, QueryRunner } from 'typeorm';

// Fecha o ciclo funcional de cupom em Corridas (auditoria de certificação
// 100% produção): `corridas.cupom_codigo` já existia mas nunca era aplicado
// ao valor final. Esta migration cria a infraestrutura pra aplicar o desconto
// de forma segura e concorrente:
//
//  • `corridas.cupom_id`       — vínculo resolvido (não só o código digitado)
//                                 com o cupom validado na criação da corrida.
//  • `corridas.desconto_cupom` — valor real do desconto aplicado no
//                                 fechamento (registrado pra reconciliação/
//                                 auditoria, nunca recalculado depois).
//  • `cupom_usos`              — uma linha por (cupom, corrida) — garante
//                                 idempotência de registro (unique em
//                                 corrida_id) e permite contar quantas vezes
//                                 CADA passageiro já usou um cupom
//                                 (limiteUsoPorUsuario), o que o contador
//                                 agregado `cupons.total_usado` sozinho não
//                                 sustenta.
export class AddCupomToCorridas1700000117000 implements MigrationInterface {
  name = 'AddCupomToCorridas1700000117000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS cupom_id UUID NULL`);
    await qr.query(`ALTER TABLE corridas ADD COLUMN IF NOT EXISTS desconto_cupom DECIMAL(10,2) NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corridas_cupom_id ON corridas(cupom_id) WHERE cupom_id IS NOT NULL`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS cupom_usos (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        cupom_id UUID NOT NULL,
        passageiro_id UUID NOT NULL,
        corrida_id UUID NOT NULL,
        tenant_id UUID NOT NULL,
        valor_desconto DECIMAL(10,2) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    // Um cupom só pode ser consumido uma vez POR corrida — trava de
    // idempotência: se finalizar() for chamado de novo pro mesmo registro já
    // consumido (não deveria, o claim atômico do status já impede, mas é
    // defesa em profundidade), a segunda tentativa de INSERT falha em vez de
    // contar o uso duas vezes.
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_cupom_usos_corrida ON cupom_usos(corrida_id)`);
    // Usado pra contar quantas vezes ESTE passageiro já usou ESTE cupom
    // (enforcement de limiteUsoPorUsuario em CuponsService.registrarUsoAtomico).
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_cupom_usos_cupom_passageiro ON cupom_usos(cupom_id, passageiro_id)`);
    await qr.query(`
      DO $$ BEGIN
        ALTER TABLE cupom_usos
          ADD CONSTRAINT fk_cupom_usos_cupom FOREIGN KEY (cupom_id) REFERENCES cupons(id) ON DELETE CASCADE;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS cupom_usos`);
    await qr.query(`DROP INDEX IF EXISTS idx_corridas_cupom_id`);
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS desconto_cupom`);
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS cupom_id`);
  }
}
