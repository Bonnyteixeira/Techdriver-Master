import {
  Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index,
} from 'typeorm';

// Regra oficial TechDriver: Central de Atendimento = Telefone + WhatsApp.
// O canal CONVENIO foi removido na remediação de 2026-09 (auditoria A-C5).
export enum CanalAtendimento {
  TELEFONE = 'TELEFONE',
  WHATSAPP = 'WHATSAPP',
}

// Um atendimento sempre resolve numa corrida imediata OU num agendamento — a
// mesma tela ("Nova Solicitação") produz os dois. `corridaId` referencia a
// linha real correspondente (corridas.id ou corridas_agendadas.id); não há FK
// dura porque são duas tabelas de destino.
export enum TipoDestinoAtendimento {
  CORRIDA = 'CORRIDA',
  AGENDAMENTO = 'AGENDAMENTO',
}

export enum StatusAtendimento {
  ATIVO = 'ATIVO',
  CANCELADO = 'CANCELADO',
}

@Entity('atendimentos')
@Index(['tenantId'])
@Index(['tenantId', 'createdAt'])
@Index(['corridaId'])
export class Atendimento {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  // corridas.id (imediata) ou corridas_agendadas.id (agendada) — ver tipoDestino.
  @Column({ name: 'corrida_id', type: 'uuid' })
  corridaId: string;

  @Column({ name: 'tipo_destino', type: 'enum', enum: TipoDestinoAtendimento, default: TipoDestinoAtendimento.CORRIDA })
  tipoDestino: TipoDestinoAtendimento;

  // Operador que realizou o atendimento — resolvido do JWT no servidor, nunca
  // enviado pelo cliente (auditoria A-C1: rastreabilidade do operador).
  @Column({ name: 'operador_user_id', type: 'uuid' })
  operadorUserId: string;

  @Column({ type: 'enum', enum: CanalAtendimento })
  canal: CanalAtendimento;

  @Column({ name: 'cliente_nome' })
  clienteNome: string;

  @Column({ name: 'cliente_telefone' })
  clienteTelefone: string;

  // Passageiro real (avulso ou com conta) vinculado a esta corrida — permite o
  // join do Histórico com a corrida e o Dashboard por passageiro.
  @Column({ name: 'passageiro_id', type: 'uuid', nullable: true })
  passageiroId: string | null;

  @Column({ name: 'categoria_id', type: 'uuid', nullable: true })
  categoriaId: string | null;

  // Estimativa AUTORITATIVA (POST /corridas/estimar / PricingEngine) no momento
  // do atendimento. O valor faturado real vem de corridas.valor_total — o
  // Histórico mostra os dois e o delta (auditoria A-A2).
  @Column({ name: 'valor_estimado', type: 'decimal', precision: 10, scale: 2, default: 0 })
  valorEstimado: number;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  @Column({ type: 'enum', enum: StatusAtendimento, default: StatusAtendimento.ATIVO })
  status: StatusAtendimento;

  @Column({ name: 'cancelamento_motivo', type: 'text', nullable: true })
  cancelamentoMotivo: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
