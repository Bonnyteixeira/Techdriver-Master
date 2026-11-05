// Tela de Solicitar Corrida — tipos alinhados ao backend real (ver
// backend/src/service-categories/, backend/src/custom-services/,
// backend/src/corridas/dto/create-corrida.dto.ts). Nada aqui é fixo/mockado
// na interface — tudo carregado do Painel Master via API (BR-RIDE-021/022).

// P2-08 — o que GET /service-categories devolve para o app (CategoriaPublica
// em backend/src/service-categories/categoria-publica.ts): rótulo e visual,
// nunca a fórmula de preço — o valor vem sempre da estimativa do servidor.
export interface RideServiceCategoryDto {
  id: string;
  name: string;
  description: string | null;
  serviceType: string;
  vehicleType: string;
  iconUrl: string | null;
  imageUrl: string | null;
  mainImageUrl: string | null;
  galleryImages: string[] | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  maxWeightKg: number | null;
  allowsScheduling: boolean;
  allowsIntercity: boolean;
  // RN-077 — definidos pela franquia; null = não informado.
  maxPassengers?: number | null;
  maxLuggage?: number | null;
  allowsPets?: boolean;
}

// Missão Enterprise Gold Final (achado M) — `config.regras` já era enviado
// pelo backend (getAvailableServices devolve a entidade completa), só não
// era lido no app. Espelha RegrasConfig em
// backend/src/custom-services/custom-service-operational-rules.ts.
export interface CustomServiceRegrasDto {
  solicitarObservacao?: boolean;
  solicitarUpload?: boolean;
  exigirConfirmacaoMotorista?: boolean;
  exigirConfirmacaoPassageiro?: boolean;
  exigirAprovacaoOperacional?: boolean;
  permitirAgendamento?: boolean;
}

export interface CustomServiceOptionDto {
  id: string;
  nome: string;
  descricao: string | null;
  icone: string;
  cor: string;
  config: { precificacao?: { tipo?: string; valor?: number }; regras?: CustomServiceRegrasDto };
}

export interface PlaceSuggestionDto {
  placeId: string;
  mainText: string;
  secondaryText: string | null;
}

export interface PlaceDetailsDto {
  placeId: string;
  formattedAddress: string;
  lat: number;
  lng: number;
}

export type FavoritePlaceType = 'CASA' | 'TRABALHO' | 'OUTRO';

export interface FavoritePlaceDto {
  id: string;
  tipo: FavoritePlaceType;
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export interface RecentDestinationDto {
  endereco: string;
  lat: number | null;
  lng: number | null;
}

export interface RideEstimateDto {
  distanciaKm: number;
  tempoMin: number;
  categoria: RideServiceCategoryDto | null;
  servicosSolicitados: CustomServiceOptionDto[];
  tarifaBase: number;
  totalServicos: number;
  taxasAdicionais: number;
  acrescimoPercentual: number;
  total: number;
  descontoCupom?: number;
  cupomMensagem?: string | null;
  // RN-041 / P0-12 — cotação travada emitida pelo servidor junto com a
  // estimativa: POST /corridas exige `quoteId` e cobra o `total` dela.
  quoteId?: string;
  expiraEm?: string;
  validadeSegundos?: number;
  // RN-042 — 'ROTA_REAL' (Google Routes) ou 'ESTIMATIVA_LINHA_RETA' (fallback).
  fonteRota?: 'ROTA_REAL' | 'ESTIMATIVA_LINHA_RETA';
  polyline?: string | null;
  // RN-043 — 'DENTRO' ou 'NAO_CONFIGURADA' (fora da área = 422 na estimativa).
  cobertura?: 'DENTRO' | 'NAO_CONFIGURADA';
}

// P2-08 — uma linha de POST /corridas/estimar/lote: a estimativa (com a
// própria cotação) ou o motivo de a categoria não estar disponível.
export interface RideBatchEstimateItemDto {
  categoriaId: string;
  estimativa: RideEstimateDto | null;
  erro: { status: number; code: string | null; mensagem: string } | null;
  // F2-07 — chegada do motorista mais próximo da categoria (null = ninguém por perto).
  etaMotorista?: RideDriverEtaDto | null;
}

export interface RideDriverEtaDto {
  minutos: number;
  distanciaKm: number;
  fonte: 'ESTIMATIVA_LINHA_RETA';
}

// P0-14 — mesmo nome do ParadaDto do backend (`endereco`, não `address`).
export interface RideStopPoint {
  endereco: string;
  lat: number;
  lng: number;
}

export interface CouponValidationDto {
  valido: boolean;
  desconto: number;
  mensagem: string;
}

// Métodos aceitos por POST /corridas (Corrida.PagamentoMetodo).
export type RidePaymentMethod = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'CARTEIRA_DIGITAL' | 'DINHEIRO';

// Saldo da Carteira — só leitura aqui (decide se a opção aparece na escolha
// de forma de pagamento). Recarregar é função do módulo Carteira, ver
// '../wallet/wallet.types'.
export interface WalletBalanceDto {
  wallet: { id: string; balance: number; balanceBlocked: number };
  usarCarteiraAutomaticamente: boolean;
}
