import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Fluxo completo de saque do motorista — mais granular que o WalletTransaction
// tipo SAQUE genérico (que só tem PENDENTE/CONCLUIDO/FALHA/CANCELADO): aqui
// cada etapa da operação fica registrada, alimentando o submódulo Saques da
// Gestão Operacional. O valor solicitado é bloqueado na carteira assim que a
// solicitação é criada (balance → balanceBlocked) — só é debitado de verdade
// (sai da carteira) quando marcado como PAGO; se REJEITADO, volta pro saldo
// disponível.
export enum WithdrawalStatus {
  SOLICITADO = 'SOLICITADO',
  EM_ANALISE = 'EM_ANALISE',
  APROVADO = 'APROVADO',
  PROCESSANDO = 'PROCESSANDO',
  PAGO = 'PAGO',
  REJEITADO = 'REJEITADO',
  // Saque automático que o gateway não executou (recusa definitiva ou falha
  // confirmada) — o valor bloqueado volta ao saldo disponível na mesma transação.
  FALHOU = 'FALHOU',
}

@Entity('withdrawal_requests')
export class WithdrawalRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ name: 'wallet_id' })
  walletId: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  // Snapshot da chave Pix no momento da solicitação — se o motorista trocar a
  // chave da carteira depois, este saque específico continua com a chave que
  // valia quando foi pedido.
  // Nullable desde o saque automático: destino pode ser conta bancária (TED).
  @Column({ name: 'pix_key', type: 'varchar', nullable: true })
  pixKey: string | null;

  // ─── Saque automático (transferência real pelo gateway) ───────────────
  @Column({ default: false })
  automatico: boolean;

  /** tenant_payment_providers.id que executou a transferência. */
  @Column({ name: 'gateway_provider_id', type: 'uuid', nullable: true })
  gatewayProviderId: string | null;

  /** Id da transferência no gateway (Asaas transfer.id / Efí idEnvio). */
  @Column({ name: 'external_id', type: 'varchar', length: 100, nullable: true })
  externalId: string | null;

  /** Último status cru informado pelo gateway (DONE, BANK_PROCESSING, REALIZADO…). */
  @Column({ name: 'gateway_status', type: 'varchar', length: 40, nullable: true })
  gatewayStatus: string | null;

  @Column({ name: 'motivo_falha', type: 'text', nullable: true })
  motivoFalha: string | null;

  @Column({ name: 'comprovante_url', type: 'text', nullable: true })
  comprovanteUrl: string | null;

  /** Chave enviada pelo app a cada clique em "Sacar" — repetir a mesma chave nunca gera outro saque. */
  @Column({ name: 'idempotency_key', type: 'varchar', length: 80, nullable: true })
  idempotencyKey: string | null;

  @Column({ name: 'destino_tipo', type: 'varchar', length: 10, nullable: true })
  destinoTipo: 'PIX' | 'CONTA' | null;

  /** Destino para exibição (chave/conta mascarada) — o completo só vai ao gateway. */
  @Column({ name: 'destino_mascarado', type: 'varchar', length: 80, nullable: true })
  destinoMascarado: string | null;

  @Column({ name: 'falhou_em', type: 'timestamp', nullable: true })
  falhouEm: Date | null;

  @Column({ name: 'ultima_conciliacao_em', type: 'timestamp', nullable: true })
  ultimaConciliacaoEm: Date | null;

  @Column({ name: 'tentativas_conciliacao', type: 'int', default: 0 })
  tentativasConciliacao: number;

  // Certificação de produção (Financeiro — fechamento Go-Live, achado real):
  // solicitarComoMotorista() aceita um pixKey opcional informado pelo próprio
  // motorista, que tem PRIORIDADE sobre a chave Principal cadastrada em
  // Formas de Recebimento — uma sessão comprometida (device roubado, token
  // vazado) podia redirecionar um saque de dinheiro real pra uma chave nunca
  // cadastrada na plataforma, sem nenhum sinal disso pro admin que aprova.
  // Este flag não bloqueia o saque (o motorista pode legitimamente querer
  // sacar pra outra chave) — só torna o desvio VISÍVEL pra quem aprova.
  @Column({ name: 'pix_key_divergente', default: false })
  pixKeyDivergente: boolean;

  @Column({ type: 'varchar', default: WithdrawalStatus.SOLICITADO })
  status: WithdrawalStatus;

  @Column({ name: 'motivo_rejeicao', nullable: true })
  motivoRejeicao: string | null;

  @Column({ name: 'aprovado_por', nullable: true })
  aprovadoPor: string | null;

  @Column({ name: 'aprovado_em', type: 'timestamp', nullable: true })
  aprovadoEm: Date | null;

  @Column({ name: 'processado_em', type: 'timestamp', nullable: true })
  processadoEm: Date | null;

  @Column({ name: 'pago_em', type: 'timestamp', nullable: true })
  pagoEm: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
