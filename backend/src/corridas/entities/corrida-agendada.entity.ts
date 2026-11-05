import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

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

  // RN-078 — agendamento feito pelo passageiro no app (migration 1700000231000).
  // Guarda o que a corrida real precisa no disparo: pontos e paradas,
  // categoria, pagamento, cupom e o preço travado da cotação (`valorCotado`,
  // herdado pela corrida). NULL nos agendamentos do painel (só texto).
  @Column({ name: 'origem_lat', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  origemLat: number | null;

  @Column({ name: 'origem_lng', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  origemLng: number | null;

  @Column({ name: 'destino_lat', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  destinoLat: number | null;

  @Column({ name: 'destino_lng', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  destinoLng: number | null;

  @Column({ type: 'jsonb', nullable: true })
  paradas: { endereco?: string; lat: number; lng: number }[] | null;

  @Column({ name: 'categoria_id', type: 'uuid', nullable: true })
  categoriaId: string | null;

  @Column({ name: 'pagamento_metodo', type: 'varchar', length: 30, nullable: true })
  pagamentoMetodo: string | null;

  @Column({ name: 'cupom_codigo', type: 'varchar', length: 30, nullable: true })
  cupomCodigo: string | null;

  @Column({ name: 'cotacao_id', type: 'uuid', nullable: true })
  cotacaoId: string | null;

  @Column({ name: 'valor_cotado', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  valorCotado: number | null;

  /** Instante agendado (com fuso). `data`/`hora` seguem em horário de Brasília para o scheduler. */
  @Column({ name: 'agendado_para', type: 'timestamptz', nullable: true })
  agendadoPara: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
