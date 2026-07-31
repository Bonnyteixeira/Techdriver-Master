import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum CorridaStatus {
  SOLICITADA = 'SOLICITADA',
  BUSCANDO_MOTORISTA = 'BUSCANDO_MOTORISTA',
  MOTORISTA_ACEITO = 'MOTORISTA_ACEITO',
  MOTORISTA_A_CAMINHO = 'MOTORISTA_A_CAMINHO',
  MOTORISTA_CHEGOU = 'MOTORISTA_CHEGOU',
  EM_ANDAMENTO = 'EM_ANDAMENTO',
  FINALIZADA = 'FINALIZADA',
  CANCELADA = 'CANCELADA',
}

export enum PagamentoMetodo {
  PIX = 'PIX',
  CARTAO_CREDITO = 'CARTAO_CREDITO',
  CARTAO_DEBITO = 'CARTAO_DEBITO',
  CARTEIRA_DIGITAL = 'CARTEIRA_DIGITAL',
  DINHEIRO = 'DINHEIRO',
}

export enum PagamentoStatus {
  PENDENTE = 'PENDENTE',
  APROVADO = 'APROVADO',
  RECUSADO = 'RECUSADO',
  ESTORNADO = 'ESTORNADO',
}

export enum CancelamentoMotivo {
  PASSAGEIRO_CANCELOU = 'PASSAGEIRO_CANCELOU',
  MOTORISTA_CANCELOU = 'MOTORISTA_CANCELOU',
  TEMPO_ESGOTADO = 'TEMPO_ESGOTADO',
  PROBLEMA_TECNICO = 'PROBLEMA_TECNICO',
  MOTORISTA_NAO_ENCONTRADO = 'MOTORISTA_NAO_ENCONTRADO',
}

@Entity('corridas')
export class Corrida {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ name: 'motorista_id', nullable: true })
  motoristaId: string;

  @Column({ name: 'veiculo_id', nullable: true })
  veiculoId: string;

  // P7 (hardening — certificação nacional): antes desta coluna, `Corrida` não
  // tinha nenhum vínculo real com `ServiceCategory` — regras de Tarifa
  // Dinâmica com aplicação ESPECIFICAS (por categoria) não tinham como ser
  // resolvidas no fechamento automático de uma corrida real (só funcionavam
  // na estimativa manual do atendimento, que já recebe a categoria escolhida
  // pelo operador). Nullable: corridas antigas e fluxos que ainda não
  // escolhem categoria continuam funcionando, só sem efeito de ESPECIFICAS
  // (comportamento honesto — nunca "inventa" categoria).
  @Column({ name: 'categoria_id', nullable: true })
  categoriaId: string | null;

  @Column({ type: 'enum', enum: CorridaStatus, default: CorridaStatus.SOLICITADA })
  status: CorridaStatus;

  // Origem
  @Column({ name: 'origem_endereco' })
  origemEndereco: string;

  @Column({ name: 'origem_lat', type: 'decimal', precision: 10, scale: 7, nullable: true })
  origemLat: number;

  @Column({ name: 'origem_lng', type: 'decimal', precision: 10, scale: 7, nullable: true })
  origemLng: number;

  // Destino
  @Column({ name: 'destino_endereco' })
  destinoEndereco: string;

  @Column({ name: 'destino_lat', type: 'decimal', precision: 10, scale: 7, nullable: true })
  destinoLat: number;

  @Column({ name: 'destino_lng', type: 'decimal', precision: 10, scale: 7, nullable: true })
  destinoLng: number;

  // Métricas
  @Column({ name: 'distancia_km', type: 'decimal', precision: 8, scale: 2, nullable: true })
  distanciaKm: number;

  @Column({ name: 'duracao_minutos', nullable: true })
  duracaoMinutos: number;

  // Financeiro
  @Column({ name: 'tarifa_base', type: 'decimal', precision: 10, scale: 2, nullable: true })
  tarifaBase: number;

  @Column({ name: 'tarifa_dinamica_multiplicador', type: 'decimal', precision: 4, scale: 2, default: 1 })
  tarifaDinamicaMultiplicador: number;

  @Column({ name: 'valor_total', type: 'decimal', precision: 10, scale: 2, nullable: true })
  valorTotal: number;

  @Column({ name: 'comissao_plataforma', type: 'decimal', precision: 10, scale: 2, nullable: true })
  comissaoPlataforma: number;

  @Column({ name: 'valor_motorista', type: 'decimal', precision: 10, scale: 2, nullable: true })
  valorMotorista: number;

  @Column({ name: 'pagamento_metodo', type: 'enum', enum: PagamentoMetodo, nullable: true })
  pagamentoMetodo: PagamentoMetodo;

  @Column({ name: 'pagamento_status', type: 'enum', enum: PagamentoStatus, default: PagamentoStatus.PENDENTE })
  pagamentoStatus: PagamentoStatus;

  // Avaliações
  @Column({ name: 'rating_passageiro', type: 'decimal', precision: 2, scale: 1, nullable: true })
  ratingPassageiro: number;

  @Column({ name: 'rating_motorista', type: 'decimal', precision: 2, scale: 1, nullable: true })
  ratingMotorista: number;

  @Column({ name: 'comentario_passageiro', nullable: true })
  comentarioPassageiro: string;

  // Cancelamento
  @Column({ name: 'cancelamento_motivo', type: 'enum', enum: CancelamentoMotivo, nullable: true })
  cancelamentoMotivo: CancelamentoMotivo;

  @Column({ name: 'cancelamento_descricao', nullable: true })
  cancelamentoDescricao: string;

  // Preenchidos por DispatchService.resolve() na criação da corrida — qual dos
  // 6 métodos configurados foi de fato aplicado e quem foi convocado (1 motorista
  // pros métodos determinísticos, N para Oferta Aberta/Leilão). Nulos quando
  // nenhum motorista com ping recente foi encontrado — a corrida segue disponível
  // pra atribuição manual (Central de Atendimento), como já funcionava antes.
  @Column({ name: 'metodo_despacho', nullable: true })
  metodoDespacho: string | null;

  @Column({ name: 'motoristas_convocados', type: 'jsonb', nullable: true })
  motoristasConvocados: string[] | null;

  // Timestamps do ciclo de vida
  @Column({ name: 'aceito_at', nullable: true })
  aceitoAt: Date;

  @Column({ name: 'iniciado_at', nullable: true })
  iniciadoAt: Date;

  @Column({ name: 'finalizado_at', nullable: true })
  finalizadoAt: Date;

  @Column({ name: 'cancelado_at', nullable: true })
  canceladoAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
