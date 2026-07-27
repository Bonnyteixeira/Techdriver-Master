import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum DisciplinaryActionType {
  ADVERTENCIA = 'ADVERTENCIA',
  SUSPENSAO = 'SUSPENSAO',
  BLOQUEIO_PERMANENTE = 'BLOQUEIO_PERMANENTE',
}

// Histórico de ações disciplinares sobre um motorista (Tela "Bloqueios e
// Suspensões"). SUSPENSAO/BLOQUEIO_PERMANENTE também refletem no `status` real
// do Motorista via MotoristasService.suspend()/block() — esta tabela é o
// histórico, não a fonte de verdade do status atual.
@Entity('driver_disciplinary_actions')
export class DriverDisciplinaryAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'motorista_id' })
  motoristaId: string;

  @Column({ type: 'enum', enum: DisciplinaryActionType })
  tipo: DisciplinaryActionType;

  @Column()
  motivo: string;

  @Column({ nullable: true })
  observacoes: string | null;

  @Column({ name: 'data_inicial', type: 'timestamp' })
  dataInicial: Date;

  @Column({ name: 'data_final', type: 'timestamp', nullable: true })
  dataFinal: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
