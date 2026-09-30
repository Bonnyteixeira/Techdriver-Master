import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 3 — segurança, atendimento e registros sensíveis (20).
//  Pânico, incidentes, ocorrências, fraudes, bloqueios; atendimentos e
//  chamados; conversas e notificações; trilhas SIEM/IA; eventos e agendamentos
//  de corrida; corridas corporativas; contratos, documentos jurídicos e
//  contábeis, obrigações fiscais.
//
//  tenant_id NULL (decisão explícita — todas 'privado'):
//    siem_events     eventos de rede (login da Matriz, falha de login sem conta);
//                    o SiemService grava evento sem tenant com elevação declarada.
//    ai_logs, support_tickets, contracts, accounting_documents,
//    fiscal_obligations — linhas da própria Matriz.
//    conversations   conversa criada pela Matriz: visível aos MEMBROS por
//                    participação (conversation_members), não ao tenant.
//
//  Posse: DRIVER/PASSENGER só leem as próprias notificações e chamados (a
//  gravação segue no escopo do tenant — o motorista grava a notificação do
//  passageiro); passageiro só vê os próprios agendamentos.
// ─────────────────────────────────────────────────────────────────────────────
export const LOTE_3: PoliticaTabela[] = [
  { tabela: 'security_panic_events' },
  { tabela: 'security_incidents' },
  { tabela: 'security_occurrences' },
  { tabela: 'security_frauds' },
  { tabela: 'security_blocks' },
  { tabela: 'atendimentos' },
  { tabela: 'ocorrencias' },
  { tabela: 'support_tickets', nulo: 'privado', posseDeUsuario: 'opened_by' },
  { tabela: 'conversations', nulo: 'privado', participacao: { tabelaMembros: 'conversation_members', colunaReferencia: 'conversation_id', colunaUsuario: 'user_id' } },
  { tabela: 'notifications', posseDeUsuario: 'user_id' },
  { tabela: 'siem_events', nulo: 'privado' },
  { tabela: 'ai_logs', nulo: 'privado' },
  { tabela: 'ride_events', tenantTexto: true },
  { tabela: 'corridas_agendadas', posse: { coluna: 'passageiro_id', papel: 'PASSENGER' } },
  { tabela: 'corporate_rides' },
  { tabela: 'corporate_ride_requests' },
  { tabela: 'contracts', nulo: 'privado' },
  { tabela: 'juridico_documentos' },
  { tabela: 'accounting_documents', nulo: 'privado' },
  { tabela: 'fiscal_obligations', nulo: 'privado' },
];

export class RlsFaseCLote3SegurancaAtendimento1700000181000 implements MigrationInterface {
  name = 'RlsFaseCLote3SegurancaAtendimento1700000181000';

  async up(qr: QueryRunner): Promise<void> {
    await aplicarPoliticas(qr, LOTE_3);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, LOTE_3);
  }
}
