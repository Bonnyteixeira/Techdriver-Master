import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 7 — catálogo e conteúdo de rede (20 tabelas). Fecha as
//  142 tabelas com tenant_id que a Fase B não cobria.
//
//  tenant_id NULL = conteúdo publicado pela Matriz para a REDE inteira
//  (motivos de exclusão de conta, categorias de reclamação e de achados e
//  perdidos, central de ajuda, FAQ/base de conhecimento, SLAs padrão, dicas de
//  segurança, comunicados, cercas e pontos/eventos/rotas de rede): 'catalogo'
//  em todas as anuláveis — franquia, motorista e passageiro LEEM; só a Matriz
//  (contexto de rede) cria, altera ou apaga. A linha da franquia continua
//  isolada por tenant como em todo o resto.
// ─────────────────────────────────────────────────────────────────────────────
export const LOTE_7: PoliticaTabela[] = [
  { tabela: 'account_deletion_reasons', nulo: 'catalogo' },
  { tabela: 'cities', nulo: 'catalogo' },
  { tabela: 'comunicados', nulo: 'catalogo' },
  { tabela: 'complaint_categories', nulo: 'catalogo' },
  { tabela: 'critical_routes', nulo: 'catalogo' },
  { tabela: 'franchisees' },
  { tabela: 'geofences', nulo: 'catalogo' },
  { tabela: 'help_articles', nulo: 'catalogo' },
  { tabela: 'help_categories', nulo: 'catalogo' },
  { tabela: 'help_faq_items', nulo: 'catalogo' },
  { tabela: 'lost_item_categories', nulo: 'catalogo' },
  { tabela: 'security_risk_areas' },
  { tabela: 'security_risk_overlays' },
  { tabela: 'security_rules' },
  { tabela: 'security_tips', nulo: 'catalogo' },
  { tabela: 'strategic_points', nulo: 'catalogo' },
  { tabela: 'support_faq_items', nulo: 'catalogo' },
  { tabela: 'support_knowledge_articles', nulo: 'catalogo' },
  { tabela: 'support_sla_configs', nulo: 'catalogo' },
  { tabela: 'urban_events', nulo: 'catalogo' },
];

export class RlsFaseCLote7Catalogo1700000185000 implements MigrationInterface {
  name = 'RlsFaseCLote7Catalogo1700000185000';

  async up(qr: QueryRunner): Promise<void> {
    await aplicarPoliticas(qr, LOTE_7);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, LOTE_7);
  }
}
