import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 1 — financeiro e credenciais de pagamento (21 tabelas).
//  Maior exposição fora da Fase B: dados bancários/Pix/cartão de motoristas e
//  passageiros, credenciais de gateway, recargas, diárias, faturas, pedidos,
//  comissões, folha de pagamento.
//
//  Decisões sobre tenant_id NULL (as três tabelas anuláveis deste lote):
//    tenant_payment_providers  'privado' — o gateway de rede guarda credenciais;
//      o fallback para ele (PaymentRouterService, tokenização de cartão) declara
//      elevação de rede explícita no código em vez de abrir a linha à franquia.
//    payment_routing_rules     'privado' — idem (roteamento default da Matriz).
//    payroll_entries           'privado' — folha dos funcionários da própria Matriz.
//
//  Posse (papel dono só vê o próprio perfil): contas bancárias e chaves Pix do
//  motorista; cartões, chaves Pix e recargas do passageiro; diárias do motorista.
// ─────────────────────────────────────────────────────────────────────────────
export const LOTE_1: PoliticaTabela[] = [
  { tabela: 'driver_bank_accounts', posse: { coluna: 'driver_id', papel: 'DRIVER' } },
  { tabela: 'driver_pix_keys', posse: { coluna: 'driver_id', papel: 'DRIVER' } },
  { tabela: 'passenger_card_tokens', posse: { coluna: 'passenger_id', papel: 'PASSENGER' } },
  { tabela: 'passenger_pix_keys', posse: { coluna: 'passenger_id', papel: 'PASSENGER' } },
  { tabela: 'tenant_payment_providers', nulo: 'privado' },
  { tabela: 'payment_routing_rules', nulo: 'privado' },
  { tabela: 'wallet_topups', posse: { coluna: 'passenger_id', papel: 'PASSENGER' } },
  { tabela: 'driver_daily_payments', posse: { coluna: 'driver_id', papel: 'DRIVER' } },
  { tabela: 'driver_billing_plans' },
  { tabela: 'settlement_outbox' },
  { tabela: 'controladoria_snapshot' },
  { tabela: 'corporate_invoices' },
  { tabela: 'corporate_contracts' },
  { tabela: 'marketplace_orders' },
  { tabela: 'marketplace_commissions' },
  { tabela: 'marketplace_subscriptions' },
  { tabela: 'cupom_usos' },
  { tabela: 'marketing_cashbacks' },
  { tabela: 'marketing_loyalty_redemptions' },
  { tabela: 'marketing_driver_bonus_rewards' },
  { tabela: 'payroll_entries', nulo: 'privado' },
];

export class RlsFaseCLote1Financeiro1700000179000 implements MigrationInterface {
  name = 'RlsFaseCLote1Financeiro1700000179000';

  async up(qr: QueryRunner): Promise<void> {
    await aplicarPoliticas(qr, LOTE_1);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, LOTE_1);
  }
}
