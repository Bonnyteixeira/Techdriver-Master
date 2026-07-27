import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum PassengerDisciplinaryActionType {
  ADVERTENCIA = 'ADVERTENCIA',
  SUSPENSAO = 'SUSPENSAO',
  BLOQUEIO_PERMANENTE = 'BLOQUEIO_PERMANENTE',
}

// Histórico de ações disciplinares sobre um passageiro (Tela "Bloqueios e
// Suspensões"), mesmo padrão de DriverDisciplinaryAction. SUSPENSAO/
// BLOQUEIO_PERMANENTE também refletem no `status` real do Passageiro via
// PassageirosService.suspend()/block() — esta tabela é o histórico, não a
// fonte de verdade do status atual.
@Entity('passenger_disciplinary_actions')
export class PassengerDisciplinaryAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ type: 'enum', enum: PassengerDisciplinaryActionType })
  tipo: PassengerDisciplinaryActionType;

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
