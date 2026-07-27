import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Operações financeiras roteáveis — mesmas 8 chaves já usadas pela tela
// "Roteamento Financeiro" (RoteamentoFinanceiro no frontend), agora uma linha
// por operação em vez de um blob único em `settings`.
export enum OperacaoFinanceira {
  COBRANCA_FRANQUIAS = 'cobrancaFranquias',
  ASSINATURAS_MOTORISTAS = 'assinaturasMotoristas',
  PIX = 'pix',
  CARTAO_CREDITO = 'cartaoCredito',
  PARCELAMENTO = 'parcelamento',
  BOLETO = 'boleto',
  DIARIAS = 'diarias',
  PAGAMENTOS_FUTUROS = 'pagamentosFuturos',
}

// PIX → Mercado Pago, se indisponível → Asaas, se indisponível → Efí: cada
// prioridade é uma linha própria (RN oficial de failover). A tela atual só
// grava prioridade 1 (um Select por operação) — o schema já nasce pronto pra
// prioridade 2+ quando o failover for ativado, sem migration nova.
@Entity('payment_routing_rules')
export class PaymentRoutingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string | null;

  @Column({ type: 'varchar' })
  operacao: OperacaoFinanceira;

  @Column({ name: 'tenant_payment_provider_id' })
  tenantPaymentProviderId: string;

  @Column({ default: 1 })
  prioridade: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
