import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 5 — operacional: marketing/cupons, analytics, mapa de
//  calor, estrutura de RH e cargos (20 tabelas).
//
//  tenant_id NULL (decisão explícita — todas 'privado'):
//    heatmap_network_snapshots  a grade de REDE (9.836 linhas nulas): só a
//      Matriz e o job de snapshot (contexto de rede) a leem.
//    hr_departments, hr_funcoes departamentos e funções da própria Matriz.
//  Os snapshots de analytics usam o tenant sentinela 00000000-… para a linha
//  de REDE — nenhuma franquia tem esse id, então ela também só aparece com bypass.
//
//  Posse: o passageiro só vê os próprios cupons vinculados e disparos de
//  promoção automática.
// ─────────────────────────────────────────────────────────────────────────────
export const LOTE_5: PoliticaTabela[] = [
  { tabela: 'marketing_auto_promotion_dispatches', posse: { coluna: 'passageiro_id', papel: 'PASSENGER' } },
  { tabela: 'marketing_auto_promotions' },
  { tabela: 'marketing_calendar_events' },
  { tabela: 'marketing_campaigns' },
  { tabela: 'marketing_driver_bonuses' },
  { tabela: 'marketing_loyalty_programs' },
  { tabela: 'marketing_referral_programs' },
  { tabela: 'marketing_segments' },
  { tabela: 'cupons' },
  { tabela: 'cupons_vinculados', posse: { coluna: 'passageiro_id', papel: 'PASSENGER' } },
  { tabela: 'analytics_hist_consolidado' },
  { tabela: 'analytics_live_snapshot' },
  { tabela: 'analytics_rollup_diario' },
  { tabela: 'heatmap_daily_uniques' },
  { tabela: 'heatmap_snapshots' },
  { tabela: 'heatmap_window_uniques' },
  { tabela: 'heatmap_network_snapshots', nulo: 'privado' },
  { tabela: 'hr_departments', nulo: 'privado' },
  { tabela: 'hr_funcoes', nulo: 'privado' },
  { tabela: 'admin_cargos' },
];

export class RlsFaseCLote5MarketingAnalytics1700000183000 implements MigrationInterface {
  name = 'RlsFaseCLote5MarketingAnalytics1700000183000';

  async up(qr: QueryRunner): Promise<void> {
    await aplicarPoliticas(qr, LOTE_5);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, LOTE_5);
  }
}
