import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria + Remediação Enterprise da Central de Comunicação (2026-09).
//
// 1) conversations.permission_mode — a permissão de grupo (Todos/Somente
//    Admins/Somente Leitura) era só um overlay em localStorage, nunca
//    aplicado no backend (achado CRÍTICO). Persistida de verdade aqui.
// 2) configuracoes_central_comunicacao — os 10 campos da tela Configurações
//    viviam só em localStorage, por navegador. Uma linha por tenant.
export class CentralComunicacaoEnterprise1700000151000 implements MigrationInterface {
  name = 'CentralComunicacaoEnterprise1700000151000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);

    await qr.query(`DO $$ BEGIN
      CREATE TYPE conversations_permission_mode_enum AS ENUM ('TODOS', 'ADMINS', 'LEITURA');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);

    await qr.query(`ALTER TABLE conversations
      ADD COLUMN IF NOT EXISTS permission_mode conversations_permission_mode_enum NOT NULL DEFAULT 'TODOS'`);

    await qr.query(`CREATE TABLE IF NOT EXISTS configuracoes_central_comunicacao (
      tenant_id                    uuid PRIMARY KEY,
      permitir_entre_franquias     boolean NOT NULL DEFAULT true,
      permitir_audios              boolean NOT NULL DEFAULT true,
      permitir_imagens             boolean NOT NULL DEFAULT true,
      permitir_arquivos            boolean NOT NULL DEFAULT true,
      notificacoes_tempo_real      boolean NOT NULL DEFAULT true,
      som_notificacao              boolean NOT NULL DEFAULT true,
      alertas_prioritarios         boolean NOT NULL DEFAULT true,
      tempo_armazenamento_dias     integer NOT NULL DEFAULT 365,
      limite_arquivos_por_conversa integer NOT NULL DEFAULT 500,
      limite_upload_mb             integer NOT NULL DEFAULT 10,
      updated_at                   timestamptz NOT NULL DEFAULT now()
    )`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS configuracoes_central_comunicacao`);
    await qr.query(`ALTER TABLE conversations DROP COLUMN IF EXISTS permission_mode`);
    await qr.query(`DROP TYPE IF EXISTS conversations_permission_mode_enum`);
  }
}
