import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

// RN-041 / P0-12 — cotação travada. Cada estimativa do app emite uma linha com
// o preço calculado no servidor, os pontos/categoria/serviços/cupom que o
// geraram e uma validade curta (COTACAO_TTL_SEGUNDOS). O create da corrida
// CONSOME a cotação (uma vez só, dentro da transação da corrida) e cobra o
// `total` travado aqui — nunca um valor recalculado minutos depois nem um
// valor mandado pelo app. Cotação vencida, já usada, de outro passageiro ou
// que não bate com a corrida pedida é recusada.
@Entity('corrida_cotacoes')
export class CorridaCotacao {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  // null quando quem estimou foi o atendimento/painel (sem passageiro ainda).
  @Column({ name: 'passageiro_id', type: 'uuid', nullable: true })
  passageiroId: string | null;

  @Column({ name: 'solicitante_user_id', type: 'uuid', nullable: true })
  solicitanteUserId: string | null;

  @Column({ name: 'categoria_id', type: 'uuid', nullable: true })
  categoriaId: string | null;

  @Column({ name: 'origem_lat', type: 'decimal', precision: 10, scale: 7, transformer: decimalTransformer })
  origemLat: number;

  @Column({ name: 'origem_lng', type: 'decimal', precision: 10, scale: 7, transformer: decimalTransformer })
  origemLng: number;

  @Column({ name: 'destino_lat', type: 'decimal', precision: 10, scale: 7, transformer: decimalTransformer })
  destinoLat: number;

  @Column({ name: 'destino_lng', type: 'decimal', precision: 10, scale: 7, transformer: decimalTransformer })
  destinoLng: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  paradas: { lat: number; lng: number }[];

  @Column({ name: 'service_option_ids', type: 'jsonb', default: () => "'[]'" })
  serviceOptionIds: string[];

  @Column({ name: 'cupom_codigo', type: 'varchar', length: 30, nullable: true })
  cupomCodigo: string | null;

  @Column({ name: 'distancia_km', type: 'decimal', precision: 8, scale: 2, transformer: decimalTransformer })
  distanciaKm: number;

  @Column({ name: 'tempo_min', type: 'int' })
  tempoMin: number;

  // RN-042 — 'ROTA_REAL' (Google Routes) ou 'ESTIMATIVA_LINHA_RETA' (fallback).
  @Column({ name: 'fonte_rota', type: 'varchar', length: 30 })
  fonteRota: string;

  @Column({ name: 'tarifa_base', type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  tarifaBase: number;

  @Column({ name: 'taxas_adicionais', type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  taxasAdicionais: number;

  @Column({ name: 'total_servicos', type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  totalServicos: number;

  @Column({ name: 'desconto_cupom', type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimalTransformer })
  descontoCupom: number;

  /** Valor travado — o que o create cobra/reserva. */
  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  total: number;

  // RN-078 — cotação de agendamento: preço calculado para este instante; só
  // serve para agendar este horário, nunca para uma corrida imediata.
  // P0-10 (Etapa 6) — componentes da dinâmica vigentes na cotação. O
  // fechamento reaproveita a mesma dinâmica (preço travado); null = cotação
  // anterior a estas colunas (o fechamento deriva de taxasAdicionais/tarifaBase).
  @Column({ name: 'acrescimo_percentual', type: 'decimal', precision: 8, scale: 4, nullable: true, transformer: decimalTransformer })
  acrescimoPercentual: number | null;

  @Column({ name: 'acrescimo_fixo', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  acrescimoFixo: number | null;

  @Column({ name: 'agendado_para', type: 'timestamptz', nullable: true })
  agendadoPara: Date | null;

  @Column({ name: 'expira_em', type: 'timestamptz' })
  expiraEm: Date;

  @Column({ name: 'consumida_em', type: 'timestamptz', nullable: true })
  consumidaEm: Date | null;

  @Column({ name: 'corrida_id', type: 'uuid', nullable: true })
  corridaId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
