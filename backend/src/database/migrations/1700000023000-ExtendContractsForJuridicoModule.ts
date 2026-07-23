import { MigrationInterface, QueryRunner } from 'typeorm';

// Fase 2 item 3 do roadmap: liga a tela "Contratos" de juridico-contratos
// (hoje 100% mock, juridico-mock.service.ts) ao backend/src/contracts já
// existente. A entidade Contract nasceu pensada só em contrato Matriz↔franquia
// (party_name/party_document/party_email singulares, contract_type restrito a
// FRANQUIA/WHITE_LABEL/PARCERIA) — a tela real do módulo Jurídico precisa de
// duas partes nomeadas (contratante/contratado) e um tipo livre (inclui
// "Contrato Personalizado"), então em vez de recriar a entidade do zero,
// estendida no lugar (Contract não tem nenhum consumidor real ainda — grep
// confirmou zero usos fora do próprio módulo — então renomear/converter é
// seguro). As outras 6 sub-telas do módulo (licenças, autorizações,
// assinaturas, documentos jurídicos, procurações, termos e políticas)
// continuam mock — não têm entidade equivalente no backend.
export class ExtendContractsForJuridicoModule1700000023000 implements MigrationInterface {
  name = 'ExtendContractsForJuridicoModule1700000023000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE contracts RENAME COLUMN party_name TO contratado_nome;
      ALTER TABLE contracts RENAME COLUMN party_document TO cpf_cnpj;
      ALTER TABLE contracts RENAME COLUMN party_email TO email;
      ALTER TABLE contracts RENAME COLUMN monthly_value TO contract_value;

      ALTER TABLE contracts ALTER COLUMN contract_type TYPE VARCHAR(60) USING contract_type::text;
      DROP TYPE IF EXISTS contracts_contract_type_enum;

      ALTER TABLE contracts
        ADD COLUMN contratante_nome VARCHAR(160),
        ADD COLUMN telefone VARCHAR(30),
        ADD COLUMN numero_contrato VARCHAR(60),
        ADD COLUMN categoria VARCHAR(80),
        ADD COLUMN responsavel VARCHAR(160),
        ADD COLUMN periodicidade VARCHAR(30),
        ADD COLUMN vinculacao VARCHAR(30),
        ADD COLUMN vinculo_nome VARCHAR(160),
        ADD COLUMN renovacao_automatica BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN arquivo_base64 TEXT,
        ADD COLUMN arquivo_nome VARCHAR(200);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE contracts
        DROP COLUMN arquivo_nome,
        DROP COLUMN arquivo_base64,
        DROP COLUMN renovacao_automatica,
        DROP COLUMN vinculo_nome,
        DROP COLUMN vinculacao,
        DROP COLUMN periodicidade,
        DROP COLUMN responsavel,
        DROP COLUMN categoria,
        DROP COLUMN numero_contrato,
        DROP COLUMN telefone,
        DROP COLUMN contratante_nome;

      CREATE TYPE contracts_contract_type_enum AS ENUM ('FRANQUIA','WHITE_LABEL','PARCERIA');
      ALTER TABLE contracts ALTER COLUMN contract_type TYPE contracts_contract_type_enum USING contract_type::contracts_contract_type_enum;

      ALTER TABLE contracts RENAME COLUMN contract_value TO monthly_value;
      ALTER TABLE contracts RENAME COLUMN email TO party_email;
      ALTER TABLE contracts RENAME COLUMN cpf_cnpj TO party_document;
      ALTER TABLE contracts RENAME COLUMN contratado_nome TO party_name;
    `);
  }
}
