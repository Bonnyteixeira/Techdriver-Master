import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum StatusPeriodoControladoria {
  ABERTO = 'ABERTO',
  EM_FECHAMENTO = 'EM_FECHAMENTO',
  FECHADO = 'FECHADO',
}

// FASE 2 (motor de Controladoria — bloqueador C10): período contábil.
// `tenant_id` NULL = período de REDE (consolidação da Matriz); um valor = período
// de uma franquia. A unicidade parcial (ver migration) garante 1 linha por
// (tenant, ano, mês). Uma vez FECHADO, lançamentos com data de referência
// dentro do mês não podem mais ser criados/editados/excluídos — só via
// reabertura autorizada e auditada. Correções entram como lançamento de ajuste.
@Entity('controladoria_periodos')
export class ControladoriaPeriodo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
  tenantId: string | null;

  @Column({ type: 'int' })
  ano: number;

  @Column({ type: 'int' })
  mes: number; // 1-12

  @Column({ type: 'enum', enum: StatusPeriodoControladoria, default: StatusPeriodoControladoria.ABERTO })
  status: StatusPeriodoControladoria;

  @Column({ name: 'fechado_por', type: 'uuid', nullable: true })
  fechadoPor: string | null;

  @Column({ name: 'fechado_em', type: 'timestamp', nullable: true })
  fechadoEm: Date | null;

  @Column({ name: 'reaberto_por', type: 'uuid', nullable: true })
  reabertoPor: string | null;

  @Column({ name: 'reaberto_em', type: 'timestamp', nullable: true })
  reabertoEm: Date | null;

  @Column({ name: 'motivo_reabertura', type: 'text', nullable: true })
  motivoReabertura: string | null;

  // Snapshot da DRE no momento do fechamento — referência imutável para
  // conferir se algo mudou depois (não é a fonte de exibição; a DRE ao vivo
  // continua sendo recalculada em SQL).
  @Column({ name: 'snapshot_dre', type: 'jsonb', nullable: true })
  snapshotDre: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
