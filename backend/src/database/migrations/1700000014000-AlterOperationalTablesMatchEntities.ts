import { MigrationInterface, QueryRunner } from 'typeorm';

// As tabelas `motoristas`, `veiculos` e `passageiros` foram criadas em
// 1700000001000-CreateOperationalTables com um formato antigo (nomes de coluna em
// inglês, alguns campos que nunca chegaram a ser usados pelo código) que nunca foi
// atualizado para acompanhar a evolução das entidades — o projeto rodou por muito
// tempo com `synchronize: true` (ver correção do script de seed), o que mascarava a
// divergência. Numa migration real (synchronize: false), essas três tabelas quebravam
// toda leitura (`column v.deleted_at does not exist` etc.). Esta migration reconcilia
// o schema com o que as entidades atuais (Motorista, Veiculo, Passageiro) realmente
// usam, e remove as colunas legadas confirmadas como não referenciadas em nenhum lugar
// do código (grep em src/ antes de cada DROP).
export class AlterOperationalTablesMatchEntities1700000014000 implements MigrationInterface {
  name = 'AlterOperationalTablesMatchEntities1700000014000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      -- ─── motoristas ─────────────────────────────────────────────────────────
      ALTER TABLE motoristas
        DROP COLUMN IF EXISTS user_id,
        DROP COLUMN IF EXISTS cnh,
        DROP COLUMN IF EXISTS photo_url,
        DROP COLUMN IF EXISTS online_status,
        DROP COLUMN IF EXISTS current_lat,
        DROP COLUMN IF EXISTS current_lng,
        DROP COLUMN IF EXISTS location_updated_at,
        DROP COLUMN IF EXISTS fcm_token,
        DROP COLUMN IF EXISTS asaas_customer_id,
        DROP COLUMN IF EXISTS rejection_reason,
        DROP COLUMN IF EXISTS password_hash,
        ADD COLUMN IF NOT EXISTS cnh_number        VARCHAR,
        ADD COLUMN IF NOT EXISTS profile_photo_url  VARCHAR,
        ADD COLUMN IF NOT EXISTS cnh_front_url      VARCHAR,
        ADD COLUMN IF NOT EXISTS cnh_back_url       VARCHAR,
        ADD COLUMN IF NOT EXISTS address_proof_url  VARCHAR,
        ADD COLUMN IF NOT EXISTS balance            DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS address            VARCHAR,
        ADD COLUMN IF NOT EXISTS city               VARCHAR,
        ADD COLUMN IF NOT EXISTS state              VARCHAR,
        ADD COLUMN IF NOT EXISTS zip_code           VARCHAR;

      -- ─── passageiros ────────────────────────────────────────────────────────
      ALTER TABLE passageiros
        DROP COLUMN IF EXISTS photo_url,
        DROP COLUMN IF EXISTS fcm_token,
        DROP COLUMN IF EXISTS asaas_customer_id,
        DROP COLUMN IF EXISTS password_hash,
        ADD COLUMN IF NOT EXISTS profile_photo_url VARCHAR,
        ADD COLUMN IF NOT EXISTS balance           DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS block_reason      VARCHAR,
        ADD COLUMN IF NOT EXISTS address           VARCHAR,
        ADD COLUMN IF NOT EXISTS city              VARCHAR,
        ADD COLUMN IF NOT EXISTS state             VARCHAR,
        ADD COLUMN IF NOT EXISTS zip_code          VARCHAR,
        ADD COLUMN IF NOT EXISTS referral_code     VARCHAR,
        ADD COLUMN IF NOT EXISTS referred_by       VARCHAR;

      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_passageiros_referral_code" ON passageiros(referral_code) WHERE referral_code IS NOT NULL;

      -- ─── veiculos ───────────────────────────────────────────────────────────
      CREATE TYPE veiculos_categoria_enum AS ENUM ('ECONOMICO','CONFORTO','PREMIUM','SUV','VAN','MOTO');
      CREATE TYPE veiculos_status_enum AS ENUM ('ATIVO','INATIVO','EM_MANUTENCAO','BLOQUEADO');

      ALTER TABLE veiculos
        DROP COLUMN IF EXISTS brand,
        DROP COLUMN IF EXISTS model,
        DROP COLUMN IF EXISTS year,
        DROP COLUMN IF EXISTS color,
        DROP COLUMN IF EXISTS plate,
        DROP COLUMN IF EXISTS category,
        DROP COLUMN IF EXISTS is_active,
        ADD COLUMN IF NOT EXISTS placa           VARCHAR NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS marca           VARCHAR NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS modelo          VARCHAR NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS ano             INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS cor             VARCHAR NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS chassi          VARCHAR,
        ADD COLUMN IF NOT EXISTS categoria       veiculos_categoria_enum NOT NULL DEFAULT 'ECONOMICO',
        ADD COLUMN IF NOT EXISTS status          veiculos_status_enum NOT NULL DEFAULT 'ATIVO',
        ADD COLUMN IF NOT EXISTS foto_url        VARCHAR,
        ADD COLUMN IF NOT EXISTS crlv_url        VARCHAR,
        ADD COLUMN IF NOT EXISTS vistoria_url    VARCHAR,
        ADD COLUMN IF NOT EXISTS vistoria_expiry DATE,
        ADD COLUMN IF NOT EXISTS seguro_expiry   DATE,
        ADD COLUMN IF NOT EXISTS block_reason    VARCHAR,
        ADD COLUMN IF NOT EXISTS deleted_at      TIMESTAMP;

      ALTER TABLE veiculos ALTER COLUMN placa  DROP DEFAULT;
      ALTER TABLE veiculos ALTER COLUMN marca  DROP DEFAULT;
      ALTER TABLE veiculos ALTER COLUMN modelo DROP DEFAULT;
      ALTER TABLE veiculos ALTER COLUMN ano    DROP DEFAULT;
      ALTER TABLE veiculos ALTER COLUMN cor    DROP DEFAULT;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE veiculos
        DROP COLUMN IF EXISTS placa,
        DROP COLUMN IF EXISTS marca,
        DROP COLUMN IF EXISTS modelo,
        DROP COLUMN IF EXISTS ano,
        DROP COLUMN IF EXISTS cor,
        DROP COLUMN IF EXISTS chassi,
        DROP COLUMN IF EXISTS categoria,
        DROP COLUMN IF EXISTS status,
        DROP COLUMN IF EXISTS foto_url,
        DROP COLUMN IF EXISTS crlv_url,
        DROP COLUMN IF EXISTS vistoria_url,
        DROP COLUMN IF EXISTS vistoria_expiry,
        DROP COLUMN IF EXISTS seguro_expiry,
        DROP COLUMN IF EXISTS block_reason,
        DROP COLUMN IF EXISTS deleted_at,
        ADD COLUMN IF NOT EXISTS brand      VARCHAR,
        ADD COLUMN IF NOT EXISTS model      VARCHAR,
        ADD COLUMN IF NOT EXISTS year       INTEGER,
        ADD COLUMN IF NOT EXISTS color      VARCHAR,
        ADD COLUMN IF NOT EXISTS plate      VARCHAR,
        ADD COLUMN IF NOT EXISTS category   VARCHAR,
        ADD COLUMN IF NOT EXISTS is_active  BOOLEAN NOT NULL DEFAULT true;

      DROP TYPE IF EXISTS veiculos_status_enum;
      DROP TYPE IF EXISTS veiculos_categoria_enum;

      DROP INDEX IF EXISTS "IDX_passageiros_referral_code";
      ALTER TABLE passageiros
        DROP COLUMN IF EXISTS profile_photo_url,
        DROP COLUMN IF EXISTS balance,
        DROP COLUMN IF EXISTS block_reason,
        DROP COLUMN IF EXISTS address,
        DROP COLUMN IF EXISTS city,
        DROP COLUMN IF EXISTS state,
        DROP COLUMN IF EXISTS zip_code,
        DROP COLUMN IF EXISTS referral_code,
        DROP COLUMN IF EXISTS referred_by,
        ADD COLUMN IF NOT EXISTS photo_url          VARCHAR,
        ADD COLUMN IF NOT EXISTS fcm_token          VARCHAR,
        ADD COLUMN IF NOT EXISTS asaas_customer_id  VARCHAR,
        ADD COLUMN IF NOT EXISTS password_hash      VARCHAR;

      ALTER TABLE motoristas
        DROP COLUMN IF EXISTS cnh_number,
        DROP COLUMN IF EXISTS profile_photo_url,
        DROP COLUMN IF EXISTS cnh_front_url,
        DROP COLUMN IF EXISTS cnh_back_url,
        DROP COLUMN IF EXISTS address_proof_url,
        DROP COLUMN IF EXISTS balance,
        DROP COLUMN IF EXISTS address,
        DROP COLUMN IF EXISTS city,
        DROP COLUMN IF EXISTS state,
        DROP COLUMN IF EXISTS zip_code,
        ADD COLUMN IF NOT EXISTS user_id             UUID,
        ADD COLUMN IF NOT EXISTS cnh                 VARCHAR,
        ADD COLUMN IF NOT EXISTS photo_url            VARCHAR,
        ADD COLUMN IF NOT EXISTS online_status        VARCHAR,
        ADD COLUMN IF NOT EXISTS current_lat          DECIMAL(10,7),
        ADD COLUMN IF NOT EXISTS current_lng          DECIMAL(10,7),
        ADD COLUMN IF NOT EXISTS location_updated_at  TIMESTAMP,
        ADD COLUMN IF NOT EXISTS fcm_token            VARCHAR,
        ADD COLUMN IF NOT EXISTS asaas_customer_id    VARCHAR,
        ADD COLUMN IF NOT EXISTS rejection_reason     TEXT,
        ADD COLUMN IF NOT EXISTS password_hash        VARCHAR;
    `);
  }
}
