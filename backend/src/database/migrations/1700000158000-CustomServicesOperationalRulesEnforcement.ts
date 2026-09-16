import { MigrationInterface, QueryRunner } from 'typeorm';

// Missão Enterprise Gold — Serviços Personalizados (achados C2/C/L). Cada
// coluna abaixo é o mínimo real necessário pra um dos 9 toggles de "Regras
// Operacionais" (ou o critério de elegibilidade de veículo/pet) deixar de
// ser só um booleano decorativo em JSONB e passar a ter efeito de verdade
// no ciclo de vida da corrida.
export class CustomServicesOperationalRulesEnforcement1700000158000 implements MigrationInterface {
  name = 'CustomServicesOperationalRulesEnforcement1700000158000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // exigirConfirmacaoMotorista / exigirConfirmacaoPassageiro — sub-estado
    // real de confirmação pendente, sem precisar de um novo CorridaStatus
    // (mesma técnica já usada por waitingStartedAt/arrivalZoneEnteredAt).
    await queryRunner.query(`
      ALTER TABLE "corridas"
        ADD COLUMN IF NOT EXISTS "confirmacao_motorista_pendente" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "confirmacao_passageiro_pendente" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "confirmacao_passageiro_em" timestamp NULL,
        ADD COLUMN IF NOT EXISTS "aprovacao_operacional_status" varchar(20) NOT NULL DEFAULT 'NAO_REQUERIDA',
        ADD COLUMN IF NOT EXISTS "aprovacao_operacional_por" uuid NULL,
        ADD COLUMN IF NOT EXISTS "aprovacao_operacional_em" timestamp NULL,
        ADD COLUMN IF NOT EXISTS "aprovacao_operacional_motivo" text NULL,
        ADD COLUMN IF NOT EXISTS "anexos" jsonb NULL,
        ADD COLUMN IF NOT EXISTS "multa_cancelamento_valor" numeric(10,2) NULL,
        ADD COLUMN IF NOT EXISTS "multa_cancelamento_motivo" text NULL;
    `);

    // permitirAgendamento — o agendamento real (corridas_agendadas) precisa
    // carregar os mesmos 3 campos que o pedido imediato carrega, senão a
    // validação de solicitarObservacao/solicitarUpload some no momento em
    // que o scheduler materializa a Corrida real.
    await queryRunner.query(`
      ALTER TABLE "corridas_agendadas"
        ADD COLUMN IF NOT EXISTS "service_option_ids" jsonb NULL,
        ADD COLUMN IF NOT EXISTS "observacao" text NULL,
        ADD COLUMN IF NOT EXISTS "anexos" jsonb NULL;
    `);

    // Achado C — aceitaPet vira campo real por motorista (era só
    // informativo). Default true: nenhum motorista já cadastrado passa a
    // ser silenciosamente excluído de corridas que já aceitava antes desta
    // migration — zero regressão até o motorista desmarcar a opção no
    // próprio perfil.
    await queryRunner.query(`
      ALTER TABLE "motoristas"
        ADD COLUMN IF NOT EXISTS "aceita_pet" boolean NOT NULL DEFAULT true;
    `);

    // Achado C — carroceria real do veículo, distinta da faixa comercial
    // (ECONOMICO/CONFORTO/PREMIUM/SUV/VAN/MOTO já existente em
    // veiculos.categoria). Sem isso, SEDAN/COMPACTO/UTILITARIO nunca têm
    // como ser diferenciados dentro de ECONOMICO/CONFORTO. Nullable: veículo
    // sem carroceria informada é tratado como critério não verificável
    // (mesma honestidade já usada pra nível BAIRRO em Disponibilidade
    // Geográfica), nunca como bloqueio silencioso.
    await queryRunner.query(`
      ALTER TABLE "veiculos"
        ADD COLUMN IF NOT EXISTS "carroceria" varchar(20) NULL;
    `);

    // Achado L — Outbox pattern real para a liquidação financeira de
    // Serviços Personalizados. O evento é persistido na MESMA transação que
    // finaliza a corrida (corridas.service.ts finalizar()); um worker de
    // reconciliação processa/reprocessa depois, com retry+backoff e uma
    // fila de falhas permanentes (DLQ) — nunca mais fire-and-forget puro.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "settlement_outbox" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "tenant_id" uuid NOT NULL,
        "corrida_id" uuid NOT NULL,
        "payload" jsonb NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'PENDENTE',
        "tentativas" int NOT NULL DEFAULT 0,
        "proxima_tentativa_em" timestamp NOT NULL DEFAULT now(),
        "ultimo_erro" text NULL,
        "processado_em" timestamp NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "uq_settlement_outbox_corrida" UNIQUE ("corrida_id")
      );
      CREATE INDEX IF NOT EXISTS "idx_settlement_outbox_status_proxima"
        ON "settlement_outbox" ("status", "proxima_tentativa_em");
    `);

    // Achado I — a investigação desta missão descobriu que "audit_logs hash
    // chain desligado" NÃO é um stub esquecido: é uma REGRESSÃO real entre
    // dois hardenings legítimos já certificados (ver
    // 1700000122000-Gate6LeastPrivilegeAndImmutableAudit e
    // 1700000145000-GateAuditChainAsyncSealer). O REVOKE UPDATE de
    // `techdriver_app` (F-04, menor privilégio) quebrou a selagem
    // assíncrona (`audit_logs_seal_pending()`, que precisa de UPDATE pra
    // preencher chain_pos/prev_hash/row_hash) — confirmado ao vivo nos logs
    // do backend: "permission denied for table audit_logs" a cada 1s, com
    // 760 linhas presas sem selar no momento desta investigação. A correção
    // real está na migration seguinte (SECURITY DEFINER na função de
    // selagem) — nada a fazer aqui além de deixar este achado documentado
    // no relatório final, não reescrever a cadeia (que já é real e correta).
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "corridas"
        DROP COLUMN IF EXISTS "confirmacao_motorista_pendente",
        DROP COLUMN IF EXISTS "confirmacao_passageiro_pendente",
        DROP COLUMN IF EXISTS "confirmacao_passageiro_em",
        DROP COLUMN IF EXISTS "aprovacao_operacional_status",
        DROP COLUMN IF EXISTS "aprovacao_operacional_por",
        DROP COLUMN IF EXISTS "aprovacao_operacional_em",
        DROP COLUMN IF EXISTS "aprovacao_operacional_motivo",
        DROP COLUMN IF EXISTS "anexos",
        DROP COLUMN IF EXISTS "multa_cancelamento_valor",
        DROP COLUMN IF EXISTS "multa_cancelamento_motivo";
    `);
    await queryRunner.query(`
      ALTER TABLE "corridas_agendadas"
        DROP COLUMN IF EXISTS "service_option_ids",
        DROP COLUMN IF EXISTS "observacao",
        DROP COLUMN IF EXISTS "anexos";
    `);
    await queryRunner.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "aceita_pet";`);
    await queryRunner.query(`ALTER TABLE "veiculos" DROP COLUMN IF EXISTS "carroceria";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "settlement_outbox";`);
  }
}
