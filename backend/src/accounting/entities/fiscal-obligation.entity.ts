import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum FiscalObligationStatus { PENDENTE = 'PENDENTE', PAGA = 'PAGA', ATRASADA = 'ATRASADA' }

@Entity('fiscal_obligations')
export class FiscalObligation {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column() competencia: string;
  @Column({ type: 'date' }) vencimento: Date;
  @Column({ type: 'enum', enum: FiscalObligationStatus, default: FiscalObligationStatus.PENDENTE }) status: FiscalObligationStatus;
  @Column({ nullable: true }) responsavel: string | null;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
