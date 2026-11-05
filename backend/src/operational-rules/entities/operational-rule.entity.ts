import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum ModeloOperacao {
  ASSINATURA = 'ASSINATURA',
  PERCENTUAL = 'PERCENTUAL',
  DIARIA = 'DIARIA',
  HIBRIDO = 'HIBRIDO',
}

export enum ModoSaque {
  MANUAL = 'MANUAL',
  SEMIAUTOMATICO = 'SEMIAUTOMATICO',
  AUTOMATICO = 'AUTOMATICO',
}

export enum TimingRepasse {
  IMEDIATO = 'IMEDIATO',
  DIARIO = 'DIARIO',
  SEMANAL = 'SEMANAL',
  MENSAL = 'MENSAL',
}

// Coração do módulo Gestão Operacional: como o dinheiro é dividido (percentual
// motorista/franquia/matriz), como o saque funciona (modo, limites, aprovação)
// e quando um motorista fica bloqueado. Escopo em cascata — uma regra pode
// valer pra (tenant+categoria+cidade), (tenant+categoria), (tenant+cidade),
// só (tenant) ou global (Matriz, tenant_id NULL); OperationalRulesService
// resolve do mais específico pro mais genérico. categoria/cidade NULL == "vale
// pra todas".
@Entity('operational_rules')
export class OperationalRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string | null;

  @Column({ nullable: true })
  categoria: string | null;

  @Column({ nullable: true })
  cidade: string | null;

  @Column({ name: 'modelo_operacao', type: 'varchar', default: ModeloOperacao.PERCENTUAL })
  modeloOperacao: ModeloOperacao;

  @Column({ name: 'percentual_motorista', type: 'decimal', precision: 5, scale: 2, default: 80 })
  percentualMotorista: number;

  @Column({ name: 'percentual_franquia', type: 'decimal', precision: 5, scale: 2, default: 20 })
  percentualFranquia: number;

  // D1 / DEC-01 — sempre 0: a Matriz não recebe por corrida (o service recusa
  // outro valor). Mantida só por compatibilidade de contrato com o painel.
  @Column({ name: 'percentual_matriz', type: 'decimal', precision: 5, scale: 2, default: 0 })
  percentualMatriz: number;

  // Valor anterior à decisão D1 (migration 1700000290000) — só para o down().
  @Column({ name: 'percentual_matriz_legado', type: 'decimal', precision: 5, scale: 2, nullable: true, select: false })
  percentualMatrizLegado?: number | null;

  @Column({ name: 'modo_saque', type: 'varchar', default: ModoSaque.MANUAL })
  modoSaque: ModoSaque;

  @Column({ name: 'limite_diario', type: 'decimal', precision: 12, scale: 2, nullable: true })
  limiteDiario: number | null;

  @Column({ name: 'limite_semanal', type: 'decimal', precision: 12, scale: 2, nullable: true })
  limiteSemanal: number | null;

  @Column({ name: 'limite_mensal', type: 'decimal', precision: 12, scale: 2, nullable: true })
  limiteMensal: number | null;

  @Column({ name: 'quantidade_maxima_saques', type: 'int', nullable: true })
  quantidadeMaximaSaques: number | null;

  @Column({ name: 'horario_inicio_saque', type: 'varchar', length: 5, nullable: true })
  horarioInicioSaque: string | null;

  @Column({ name: 'horario_fim_saque', type: 'varchar', length: 5, nullable: true })
  horarioFimSaque: string | null;

  // Acima deste valor, exige aprovação manual mesmo em modo AUTOMATICO/SEMIAUTOMATICO.
  @Column({ name: 'valor_minimo_aprovacao', type: 'decimal', precision: 12, scale: 2, nullable: true })
  valorMinimoAprovacao: number | null;

  @Column({ name: 'timing_repasse', type: 'varchar', default: TimingRepasse.SEMANAL })
  timingRepasse: TimingRepasse;

  @Column({ name: 'bloqueio_sem_documento', default: false })
  bloqueioSemDocumento: boolean;

  @Column({ name: 'bloqueio_assinatura_vencida', default: false })
  bloqueioAssinaturaVencida: boolean;

  @Column({ name: 'bloqueio_diaria_atrasada', default: false })
  bloqueioDiariaAtrasada: boolean;

  @Column({ name: 'bloqueio_conta_suspensa', default: true })
  bloqueioContaSuspensa: boolean;

  @Column({ default: true })
  ativo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
