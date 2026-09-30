import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 4 — operacional: portal contábil, corporativo,
//  marketplace e serviços personalizados (20 tabelas).
//
//  Portal contábil (caso especial CONTADOR do ADR-0001):
//    accounting_firms  escritório GLOBAL (tenant_id NULL) é 'privado', mais a
//      leitura por VÍNCULO: a franquia lê o escritório que a atende (relação
//      em accounting_firm_tenants) e o CONTADOR lê o próprio (accounting_users).
//    exports/packages/requests/invites/relações/grants: tenant da franquia —
//      o CONTADOR alcança só as franquias dos grants (app_rls_tenant_ok).
//    Convite: preview e aceite são autorizados pelo token e rodam com
//      elevação declarada (accounting-b2b.service).
//
//  marketplace_partners (tenant_id anulável, nenhuma linha nula): 'privado'.
// ─────────────────────────────────────────────────────────────────────────────
export const LOTE_4: PoliticaTabela[] = [
  { tabela: 'accounting_exports' },
  { tabela: 'accounting_packages' },
  { tabela: 'accounting_requests' },
  { tabela: 'accounting_invites' },
  { tabela: 'accounting_firm_tenants' },
  { tabela: 'accounting_user_grants' },
  {
    tabela: 'accounting_firms', nulo: 'privado',
    vinculoLeitura: 'id IN (SELECT r.accounting_firm_id FROM accounting_firm_tenants r WHERE r.tenant_id = app_current_tenant())'
      + ' OR id IN (SELECT au.escritorio_id FROM accounting_users au WHERE au.user_id = app_current_user())',
  },
  { tabela: 'corporate_companies' },
  { tabela: 'corporate_cost_centers' },
  { tabela: 'corporate_usage_rules' },
  { tabela: 'custom_services' },
  { tabela: 'custom_service_categories' },
  { tabela: 'marketplace_agreements' },
  { tabela: 'marketplace_benefits' },
  { tabela: 'marketplace_courses' },
  { tabela: 'marketplace_insurances' },
  { tabela: 'marketplace_offers' },
  { tabela: 'marketplace_partners', nulo: 'privado' },
  { tabela: 'marketplace_products' },
  { tabela: 'marketplace_services' },
];

export class RlsFaseCLote4Operacional1700000182000 implements MigrationInterface {
  name = 'RlsFaseCLote4Operacional1700000182000';

  async up(qr: QueryRunner): Promise<void> {
    await aplicarPoliticas(qr, LOTE_4);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, LOTE_4);
  }
}
