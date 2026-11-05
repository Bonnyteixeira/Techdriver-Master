import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

// P1-09 / RN-068 — contestação de valor da corrida pelo passageiro.
//   ABERTA → EM_ANALISE → PROCEDENTE | IMPROCEDENTE
// PROCEDENTE carrega o valor devolvido e como ele foi repartido (motorista e
// franquia, proporcional ao que cada um recebeu; nunca a Matriz — D1).
export enum ContestacaoStatus {
  ABERTA = 'ABERTA',
  EM_ANALISE = 'EM_ANALISE',
  PROCEDENTE = 'PROCEDENTE',
  IMPROCEDENTE = 'IMPROCEDENTE',
}

export enum ContestacaoMotivo {
  COBRANCA_INDEVIDA = 'COBRANCA_INDEVIDA',
  ROTA_MAIS_LONGA = 'ROTA_MAIS_LONGA',
  TAXA_ESPERA = 'TAXA_ESPERA',
  PEDAGIO = 'PEDAGIO',
  CUPOM_NAO_APLICADO = 'CUPOM_NAO_APLICADO',
  CORRIDA_NAO_REALIZADA = 'CORRIDA_NAO_REALIZADA',
  OUTRO = 'OUTRO',
}

@Entity('contestacoes_corrida')
export class ContestacaoCorrida {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'corrida_id' })
  corridaId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ name: 'aberta_por' })
  abertaPor: string;

  @Column({ type: 'varchar', length: 30 })
  motivo: ContestacaoMotivo;

  @Column({ type: 'text' })
  descricao: string;

  @Column({ name: 'valor_corrida', type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  valorCorrida: number;

  @Column({ name: 'valor_contestado', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  valorContestado: number | null;

  @Column({ type: 'varchar', length: 20, default: ContestacaoStatus.ABERTA })
  status: ContestacaoStatus;

  @Column({ type: 'text', nullable: true })
  resposta: string | null;

  @Column({ name: 'valor_reembolso', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  valorReembolso: number | null;

  @Column({ name: 'parte_motorista', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  parteMotorista: number | null;

  @Column({ name: 'parte_franquia', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  parteFranquia: number | null;

  @Column({ name: 'decidida_por', type: 'uuid', nullable: true })
  decididaPor: string | null;

  @Column({ name: 'decidida_at', type: 'timestamp', nullable: true })
  decididaAt: Date | null;

  // Preenchido quando os lançamentos nas carteiras foram aplicados (idempotentes).
  @Column({ name: 'reembolsada_at', type: 'timestamp', nullable: true })
  reembolsadaAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
