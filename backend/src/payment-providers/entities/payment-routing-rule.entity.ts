import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Contextos genéricos da Fase 1 do ecossistema financeiro — só a infraestrutura
// de roteamento, sem regra de negócio específica por trás de cada um ainda
// (ex.: ASSINATURA aqui é só um rótulo selecionável no roteamento, não implica
// nenhuma cobrança automática de assinatura de motorista, que fica pra uma
// fase futura). ROYALTY é exceção: já tem uma emissão real de cobrança
// (RoyaltiesSchedulerService), por já ter sido pedida e validada antes desta
// diretriz — o resto dos contextos aqui são só rótulos disponíveis.
export enum ContextoNegocio {
  CORRIDA = 'CORRIDA',
  SERVICO = 'SERVICO',
  ASSINATURA = 'ASSINATURA',
  ROYALTY = 'ROYALTY',
  MENSALIDADE = 'MENSALIDADE',
  // Repasse ao motorista (saque automático) — gateway que ENVIA o dinheiro
  // (método TRANSFERENCIA). Coluna varchar: sem migration.
  SAQUE = 'SAQUE',
  OUTROS = 'OUTROS',
}

export enum MetodoPagamento {
  PIX = 'PIX',
  BOLETO = 'BOLETO',
  CARTAO_CREDITO = 'CARTAO_CREDITO',
  CARTAO_DEBITO = 'CARTAO_DEBITO',
  TRANSFERENCIA = 'TRANSFERENCIA',
}

// Payment Routing Engine oficial (Fase 1 — só infraestrutura de recebimento):
// Tenant → Regras (contexto + método) → Payment Router → Gateway. Nunca
// resolve pelo método sozinho (o mesmo PIX pode ir pra gateways diferentes
// conforme o contexto) e nunca resolve tenant→gateway direto. Uma linha por
// (tenant, contexto, método) com até 4 gateways em cadeia de prioridade —
// falhou a prioridade 1 (timeout/API fora do ar/erro 500/erro de
// autenticação/gateway offline) tenta a 2, depois 3, depois 4, sem
// intervenção humana (quem executa o failover é o chamador — PaymentsService/
// RoyaltiesSchedulerService —, esta entidade só guarda a ordem configurada).
// Herança Matriz → Franquia: tenant_id NULL é o roteamento padrão da Matriz;
// uma franquia sem regra própria cai nele; com regra própria, sobrescreve.
@Entity('payment_routing_rules')
export class PaymentRoutingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string | null;

  @Column({ type: 'varchar' })
  contexto: ContextoNegocio;

  @Column({ name: 'metodo_pagamento', type: 'varchar' })
  metodoPagamento: MetodoPagamento;

  @Column({ name: 'gateway_prioridade_1', nullable: true })
  gatewayPrioridade1: string | null;

  @Column({ name: 'gateway_prioridade_2', nullable: true })
  gatewayPrioridade2: string | null;

  @Column({ name: 'gateway_prioridade_3', nullable: true })
  gatewayPrioridade3: string | null;

  @Column({ name: 'gateway_prioridade_4', nullable: true })
  gatewayPrioridade4: string | null;

  @Column({ default: true })
  ativo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
