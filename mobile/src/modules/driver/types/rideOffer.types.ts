// Espelha backend/src/corridas/dto/ride-offer.dto.ts — corpo único de
// GET /corridas/oferta-pendente, tudo que o RideOfferScreen precisa renderizar.

export interface RideOfferPassengerDto {
  id: string;
  name: string;
  fotoUrl: string | null;
  rating: number;
  totalRides: number;
  badges: ('PRIMEIRA_CORRIDA' | 'CLIENTE_FREQUENTE')[];
}

export interface RideOfferCategoryDto {
  id: string;
  name: string;
  iconUrl: string | null;
}

export interface RideOfferServiceDto {
  id: string;
  nome: string;
  icone: string;
  valorAdicional: number;
}

export interface RideOfferMetricsDto {
  distanciaEmbarqueKm: number;
  tempoEmbarqueMin: number;
  distanciaCorridaKm: number;
  tempoCorridaMin: number;
  distanciaTotalKm: number;
  tempoTotalMin: number;
}

export interface RideOfferFinancialsDto {
  tarifaBase: number;
  servicosPersonalizados: number;
  taxasAdicionais: number;
  total: number;
}

// Espelha PagamentoMetodo em backend/src/corridas/entities/corrida.entity.ts.
export type RideOfferPagamentoMetodo = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'CARTEIRA_DIGITAL' | 'DINHEIRO';

// Ganho real do motorista (estimativa pré-corrida, mesmo cálculo do
// fechamento — BillingPlansService.calculateCommission) — distinto de
// `financeiro.total`, que é o valor cobrado do PASSAGEIRO.
export interface RideOfferEarningsDto {
  valorMotorista: number;
  comissaoPlataforma: number;
}

export interface RideOfferDto {
  corridaId: string;
  tenantId: string;
  motoristaId: string;
  veiculoId: string | null;
  expiresAt: string;
  tempoAceiteSeg: number;
  passageiro: RideOfferPassengerDto;
  categoria: RideOfferCategoryDto;
  // Todas as categorias reais e ativas do tenant — carrossel da tela; a
  // categoria pedida (acima) é destacada comparando os ids.
  categoriasDisponiveis: RideOfferCategoryDto[];
  servicos: RideOfferServiceDto[];
  origemEndereco: string;
  origemLat: number | null;
  origemLng: number | null;
  destinoEndereco: string;
  destinoLat: number | null;
  destinoLng: number | null;
  // Posição real do motorista (mesmo GPS usado em metricas.distanciaEmbarqueKm)
  // — pro mini mapa da oferta plotar motorista→embarque; null sem GPS ainda.
  motoristaLat: number | null;
  motoristaLng: number | null;
  // Paradas intermediárias — hoje sempre [] (nenhum fluxo do passageiro as
  // popula ainda); a tela só mostra a seção quando não vazio.
  paradas: { endereco: string }[];
  observacao: string | null;
  // Missão Enterprise Gold Final (achado M) — true quando algum serviço
  // anexado tem `exigirConfirmacaoMotorista` ligado; o app precisa exibir
  // uma confirmação ANTES de aceitar e mandar `confirmarServicos: true`
  // (ver CorridasService.aceitar, backend/src/corridas/dto/ride-offer.dto.ts).
  requerConfirmacaoServicos: boolean;
  formaPagamento: RideOfferPagamentoMetodo | null;
  tipoCorrida: 'URBANA' | 'INTERMUNICIPAL' | 'INTERESTADUAL';
  metricas: RideOfferMetricsDto;
  financeiro: RideOfferFinancialsDto;
  ganhoMotorista: RideOfferEarningsDto;
}
