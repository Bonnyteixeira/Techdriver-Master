import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Missão Enterprise Gold (achado L) — Outbox pattern real para a liquidação
// financeira de uma corrida (repasses motorista/franquia/matriz). O evento é
// gravado na MESMA transação que marca a corrida FINALIZADA
// (CorridasService.finalizar()); um worker de reconciliação
// (SettlementOutboxWorkerService) processa/reprocessa depois, com retry e
// backoff. Idempotente por natureza: `liquidarRepasses()` já usa
// `WalletsService.creditSettlement`/`registrarRoyalty`, que dedupam por
// `referenceId` (índice único `idx_wallet_tx_settlement_idempotency`) — logo
// reprocessar o mesmo evento (retry manual, ou o mesmo corrida_id vindo do
// caminho rápido E da reconciliação) nunca duplica saldo.
export enum SettlementOutboxStatus {
  PENDENTE = 'PENDENTE',
  EM_PROCESSAMENTO = 'EM_PROCESSAMENTO',
  PROCESSADO = 'PROCESSADO',
  FALHA_PERMANENTE = 'FALHA_PERMANENTE', // DLQ — esgotou as tentativas
}

export interface SettlementOutboxPayload {
  comissaoPlataforma: number;
  valorMotorista: number;
  valorFranquiaServicos: number;
  splitsServicosPersonalizados: { servicoId: string; nome: string; valor: number; motoristaPct: number; franquiaPct: number; valorMotorista: number; valorFranquia: number }[];
}

@Entity('settlement_outbox')
export class SettlementOutbox {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'corrida_id' })
  corridaId: string;

  @Column({ type: 'jsonb' })
  payload: SettlementOutboxPayload;

  @Column({ type: 'varchar', length: 20, default: SettlementOutboxStatus.PENDENTE })
  status: SettlementOutboxStatus;

  @Column({ default: 0 })
  tentativas: number;

  @Column({ name: 'proxima_tentativa_em' })
  proximaTentativaEm: Date;

  @Column({ name: 'ultimo_erro', type: 'text', nullable: true })
  ultimoErro: string | null;

  @Column({ name: 'processado_em', nullable: true })
  processadoEm: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
