import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 6 — configuração da franquia (21 tabelas).
//
//  tenant_id NULL (decisão explícita, tabela a tabela):
//    'catalogo' (default de REDE sem segredo — a franquia LÊ para herdar,
//      nunca altera): dispatch_settings, dispatch_models, dispatch_category_rules
//      (Central de Despacho), operational_rules (cascata tenant→categoria→
//      cidade→default da Matriz), company_profile e company_social_links
//      (perfil público da operadora).
//    'privado': settings (a global guarda FCM_PRIVATE_KEY — a mescla de
//      defaults lê com elevação declarada em SettingsService.findAll),
//      pricing_rules (RN-MON-002: sem regra da franquia não existe tarifa de
//      rede), notification_campaigns/segments/templates (comunicação da Matriz).
//
//  Posse: o motorista só vê as próprias opções de serviço.
// ─────────────────────────────────────────────────────────────────────────────
export const LOTE_6: PoliticaTabela[] = [
  { tabela: 'branding' },
  { tabela: 'company_profile', nulo: 'catalogo' },
  { tabela: 'company_social_links', nulo: 'catalogo' },
  { tabela: 'configuracoes_central_atendimento' },
  { tabela: 'configuracoes_central_comunicacao' },
  { tabela: 'juridico_configuracoes' },
  { tabela: 'dispatch_settings', nulo: 'catalogo' },
  { tabela: 'dispatch_category_rules', nulo: 'catalogo' },
  { tabela: 'dispatch_models', nulo: 'catalogo' },
  { tabela: 'dynamic_fare_rules' },
  { tabela: 'dynamic_fare_tenant_config' },
  { tabela: 'pricing_rules', nulo: 'privado' },
  { tabela: 'service_categories' },
  { tabela: 'operational_rules', nulo: 'catalogo' },
  { tabela: 'settings', nulo: 'privado' },
  { tabela: 'tenant_locales' },
  { tabela: 'driver_service_options', posse: { coluna: 'driver_id', papel: 'DRIVER' } },
  { tabela: 'driver_document_types' },
  { tabela: 'notification_campaigns', nulo: 'privado' },
  { tabela: 'notification_segments', nulo: 'privado' },
  { tabela: 'notification_templates', nulo: 'privado' },
];

export class RlsFaseCLote6Configuracao1700000184000 implements MigrationInterface {
  name = 'RlsFaseCLote6Configuracao1700000184000';

  async up(qr: QueryRunner): Promise<void> {
    // Default de REDE lido DENTRO de uma transação de franquia (achado da
    // regressão HTTP do Lote 6: a alíquota global do DRE e as taxas padrão da
    // Controladoria sumiam para a franquia). SECURITY DEFINER e restrita aos
    // parâmetros não secretos CONTROLADORIA_* — devolve o valor como está no
    // banco (cifrado em repouso); a aplicação decifra com o transformer.
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_config_de_rede(p_key text) RETURNS text
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $F$
        SELECT value FROM settings
         WHERE tenant_id IS NULL AND key = p_key AND p_key LIKE 'CONTROLADORIA\\_%'
         LIMIT 1
      $F$`);
    await qr.query(`REVOKE ALL ON FUNCTION app_config_de_rede(text) FROM PUBLIC`);
    await qr.query(`
      DO $B$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'techdriver_app') THEN
          GRANT EXECUTE ON FUNCTION app_config_de_rede(text) TO techdriver_app;
        END IF;
      END $B$`);
    await aplicarPoliticas(qr, LOTE_6);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, LOTE_6);
    await qr.query(`DROP FUNCTION IF EXISTS app_config_de_rede(text)`);
  }
}
