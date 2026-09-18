import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum StatusAgendamento {
  AGENDADA = 'AGENDADA',
  CONFIRMADA = 'CONFIRMADA',
  EM_EXECUCAO = 'EM_EXECUCAO',
  FINALIZADA = 'FINALIZADA',
  CANCELADA = 'CANCELADA',
}

// Agendamento de corrida (Tela "Corridas Agendadas", também usada por Central
// de Atendimento na Nova Solicitação). CorridasAgendadasSchedulerService
// dispara uma Corrida real (SOLICITADA) quando `data`+`hora` chega — `corridaId`
// fica preenchido a partir daí; o ciclo de vida seguinte (aceite/andamento/
// finalização) passa a ser inteiramente da Corrida real, não mais deste registro.
@Entity('corridas_agendadas')
export class CorridaAgendada {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ type: 'date' })
  data: string;

  @Column()
  hora: string;

  @Column()
  origem: string;

  @Column()
  destino: string;

  @Column({ nullable: true })
  categoria: string | null;

  @Column({ type: 'enum', enum: StatusAgendamento, default: StatusAgendamento.AGENDADA })
  status: StatusAgendamento;

  @Column({ name: 'motorista_id', nullable: true })
  motoristaId: string | null;

  @Column({ name: 'corrida_id', nullable: true })
  corridaId: string | null;

  // Missão Enterprise Gold (achado C2, permitirAgendamento) — Serviços
  // Personalizados solicitados pro agendamento, validados contra
  // `config.regras.permitirAgendamento` na criação (CorridasAgendadasService
  // .create) e repassados pra Corrida real quando o scheduler dispara
  // (dispatch()). `observacao`/`anexos` seguem junto pelo mesmo motivo:
  // solicitarObservacao/solicitarUpload precisam valer também num
  // agendamento, não só num pedido imediato.
  @Column({ name: 'service_option_ids', type: 'jsonb', nullable: true })
  serviceOptionIds: string[] | null;

  @Column({ type: 'text', nullable: true })
  observacao: string | null;

  @Column({ type: 'jsonb', nullable: true })
  anexos: string[] | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
