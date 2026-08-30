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
  @Column({ name: 'pix_key' })
  pixKey: string;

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
