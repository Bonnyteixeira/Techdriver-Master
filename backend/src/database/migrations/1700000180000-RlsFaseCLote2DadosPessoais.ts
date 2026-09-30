import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 2 — dados pessoais (20 tabelas): contas de usuário,
//  cadastros de motorista/passageiro/veículo, RH, documentos, consentimentos e
//  pedidos LGPD, localização GPS, favoritos, indicações, avaliações.
//
//  tenant_id NULL (decisão explícita):
//    users            'privado' — equipe da Matriz. A fase de autenticação
//                     (JwtStrategy/guards) roda em contexto declarado de rede.
//    hr_employees     'privado' — funcionários da Matriz.
//    consent_records  'privado' — consentimentos da equipe da Matriz.
//    lgpd_requests    'privado' — pedidos LGPD da equipe da Matriz.
//    tracking_locations 'privado' — sem linha nula hoje; nunca é rede.
//    accounting_users 'privado' + o PRÓPRIO usuário lê a sua linha (o login do
//                     escritório contábil é global — rls_proprio_usuario).
//
//  Posse: motorista só vê o próprio cadastro/veículo/documentos/GPS/sessões/
//  sanções; passageiro só o próprio cadastro/favoritos/sanções. Em users,
//  DRIVER/PASSENGER não leem conta de outro usuário do MESMO papel.
// ─────────────────────────────────────────────────────────────────────────────
export const LOTE_2: PoliticaTabela[] = [
  // O próprio usuário lê e atualiza a PRÓPRIA conta mesmo sem tenant: a
  // conta do CONTADOR é global, e o handler de login/refresh roda no contexto
  // do papel (achado da regressão HTTP do Lote 2: login do CONTADOR dava 404).
  { tabela: 'users', nulo: 'privado', posseUsuario: true, proprioUsuario: 'id', proprioUsuarioAtualiza: true },
  { tabela: 'motoristas', posse: { coluna: 'id', papel: 'DRIVER' } },
  { tabela: 'passageiros', posse: { coluna: 'id', papel: 'PASSENGER' } },
  { tabela: 'veiculos', posse: { coluna: 'motorista_id', papel: 'DRIVER' } },
  { tabela: 'hr_employees', nulo: 'privado' },
  { tabela: 'driver_documents', posse: { coluna: 'motorista_id', papel: 'DRIVER' } },
  { tabela: 'consent_records', nulo: 'privado' },
  { tabela: 'lgpd_requests', nulo: 'privado' },
  { tabela: 'passenger_favorite_places', posse: { coluna: 'passenger_id', papel: 'PASSENGER' } },
  { tabela: 'tracking_locations', nulo: 'privado', posse: { coluna: 'driver_id', papel: 'DRIVER' } },
  { tabela: 'driver_online_sessions', posse: { coluna: 'motorista_id', papel: 'DRIVER' } },
  { tabela: 'driver_referrals' },
  { tabela: 'passenger_referrals' },
  { tabela: 'corporate_employees' },
  { tabela: 'clientes_frequentes' },
  { tabela: 'accounting_users', nulo: 'privado', proprioUsuario: 'user_id' },
  { tabela: 'support_team_members' },
  { tabela: 'driver_disciplinary_actions', posse: { coluna: 'motorista_id', papel: 'DRIVER' } },
  { tabela: 'passenger_disciplinary_actions', posse: { coluna: 'passageiro_id', papel: 'PASSENGER' } },
  { tabela: 'ratings' },
];

export class RlsFaseCLote2DadosPessoais1700000180000 implements MigrationInterface {
  name = 'RlsFaseCLote2DadosPessoais1700000180000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_rls_posse_usuario_ok(uid uuid, papel_linha text) RETURNS boolean
      LANGUAGE sql STABLE PARALLEL SAFE AS $F$
        SELECT app_current_role() NOT IN ('DRIVER', 'PASSENGER')
            OR papel_linha <> app_current_role()
            OR uid = app_current_user()
      $F$`);
    await qr.query(`
      DO $B$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'techdriver_app') THEN
          GRANT EXECUTE ON FUNCTION app_rls_posse_usuario_ok(uuid, text) TO techdriver_app;
        END IF;
      END $B$`);
    await aplicarPoliticas(qr, LOTE_2);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, LOTE_2);
    await qr.query(`DROP FUNCTION IF EXISTS app_rls_posse_usuario_ok(uuid, text)`);
  }
}
