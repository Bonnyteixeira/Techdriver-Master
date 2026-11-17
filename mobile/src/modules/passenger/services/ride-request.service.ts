import type { EsperaEmbarque } from '@modules/shared/ride-wait/esperaCorrida';
import type { EtaCorrida } from '../rides/etaCorrida';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { normalizarCarteira } from '@shared/utils/decimaisDaApi';
import {
  RideServiceCategoryDto, CustomServiceOptionDto, PlaceSuggestionDto, PlaceDetailsDto,
  FavoritePlaceDto, RecentDestinationDto, RideEstimateDto, RideStopPoint, CouponValidationDto,
  RidePaymentMethod, FavoritePlaceType, WalletBalanceDto, RideBatchEstimateItemDto,
} from '../types/rideRequest.types';

/** F2-06 — tipos de categoria que a tela de corrida imediata oferece (`?serviceType=`). */
export const TIPOS_SERVICO_CORRIDA = 'PASSENGER,MOTOTAXI';

// Tela de Solicitar Corrida — cada método aqui bate 1:1 num endpoint real
// (auditado antes de escrever qualquer coisa, ver plano da feature).
// BR-RIDE-021: nada fixo na interface, tudo carregado daqui.
export const rideRequestService = {
  // ─── Places (busca de destino) ───────────────────────────────────────────
  async placesAutocomplete(input: string, sessionToken: string, lat?: number, lng?: number): Promise<PlaceSuggestionDto[]> {
    const { data } = await api.get(Endpoints.TRACKING_PLACES_AUTOCOMPLETE, { params: { input, sessionToken, lat, lng } });
    return data.data;
  },

  async placeDetails(placeId: string, sessionToken: string): Promise<PlaceDetailsDto | null> {
    const { data } = await api.get(Endpoints.TRACKING_PLACES_DETAILS, { params: { placeId, sessionToken } });
    return data.data;
  },

  async geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
    const { data } = await api.get(Endpoints.TRACKING_GEOCODE, { params: { address } });
    return data.data;
  },

  async reverseGeocode(lat: number, lng: number): Promise<{ formattedAddress: string } | null> {
    const { data } = await api.get(Endpoints.TRACKING_REVERSE_GEOCODE, { params: { lat, lng } });
    return data.data;
  },

  async calculateRoute(originLat: number, originLng: number, destLat: number, destLng: number): Promise<{ distanceKm: number; durationMinutes: number; polyline?: string }> {
    const { data } = await api.get(Endpoints.TRACKING_ROUTE_CALCULATE, { params: { originLat, originLng, destLat, destLng } });
    return data.data;
  },

  // ─── Favoritos / Recentes ────────────────────────────────────────────────
  async getFavoritePlaces(): Promise<FavoritePlaceDto[]> {
    const { data } = await api.get(Endpoints.PASSENGER_FAVORITE_PLACES);
    return data.data;
  },

  async saveFavoritePlace(payload: { tipo: FavoritePlaceType; label?: string; address: string; lat: number; lng: number }): Promise<FavoritePlaceDto> {
    const { data } = await api.post(Endpoints.PASSENGER_FAVORITE_PLACES, payload);
    return data.data;
  },

  async deleteFavoritePlace(id: string): Promise<void> {
    await api.delete(Endpoints.PASSENGER_FAVORITE_PLACE_BY_ID(id));
  },

  async getRecentDestinations(): Promise<RecentDestinationDto[]> {
    const { data } = await api.get(Endpoints.PASSENGER_RECENT_DESTINATIONS);
    return data.data;
  },

  // ─── Categorias / Serviços Adicionais ────────────────────────────────────
  // F2-06 — `soCorrida`: só os tipos que o fluxo de corrida imediata atende
  // (categorias DELIVERY/SCHEDULED/CORPORATE da franquia não aparecem na tela
  // de pedir corrida). O filtro do Histórico continua com todas.
  async getServiceCategories(tenantId: string, opts: { soCorrida?: boolean } = {}): Promise<RideServiceCategoryDto[]> {
    const params = { tenantId, activeOnly: true, ...(opts.soCorrida ? { serviceType: TIPOS_SERVICO_CORRIDA } : {}) };
    const { data } = await api.get(Endpoints.SERVICE_CATEGORIES, { params });
    return data.data;
  },

  async getAvailableServices(tenantId: string, categoriaId?: string): Promise<CustomServiceOptionDto[]> {
    const { data } = await api.get(Endpoints.PASSENGER_AVAILABLE_SERVICES, { params: { tenantId, categoriaId } });
    return data.data;
  },

  // ─── Formas de pagamento (cadastradas no onboarding/Formas de Pagamento) ─
  async getPaymentMethods(): Promise<{
    aceitaDinheiro: boolean; metodoPagamentoPadrao: RidePaymentMethod | null;
    pixKeys: unknown[]; cards: { id: string; brand: string | null; last4: string | null; isPrincipal: boolean }[];
  }> {
    const { data } = await api.get(Endpoints.PASSENGER_PAYMENT_METHODS);
    return data.data;
  },

  // Só leitura de saldo — usada pra decidir se a opção "Carteira" aparece na
  // escolha de forma de pagamento. Recarregar é função do módulo Carteira
  // (wallet.service.ts), não desta tela.
  async getWallet(): Promise<WalletBalanceDto> {
    const { data } = await api.get(Endpoints.PASSENGER_WALLET);
    return normalizarCarteira(data.data);
  },

  // ─── Estimativa (BR-RIDE-024 — recalculada a cada mudança) ──────────────
  async estimateRide(payload: {
    tenantId: string; origemLat: number; origemLng: number; destinoLat: number; destinoLng: number;
    paradas?: { lat: number; lng: number }[]; categoriaId?: string; serviceOptionIds?: string[];
    cupomCodigo?: string;
    // RN-078 — cotação para agendar: preço do horário escolhido (ISO 8601).
    agendadoPara?: string;
  }): Promise<RideEstimateDto> {
    const { data } = await api.post(Endpoints.CORRIDA_ESTIMAR, payload);
    return data.data;
  },

  // P2-08 — lista de categorias numa chamada só (antes: um /estimar por
  // categoria). Cada linha traz a própria cotação ou o motivo da recusa.
  async estimateRideBatch(payload: {
    tenantId: string; origemLat: number; origemLng: number; destinoLat: number; destinoLng: number;
    paradas?: { lat: number; lng: number }[]; categoriaIds: string[];
  }): Promise<RideBatchEstimateItemDto[]> {
    const { data } = await api.post(Endpoints.CORRIDA_ESTIMAR_LOTE, payload);
    return data.data;
  },

  // ─── Cupom ────────────────────────────────────────────────────────────────
  async validateCoupon(codigo: string, passageiroId: string, valorCorrida?: number, categoriaId?: string): Promise<CouponValidationDto> {
    const { data } = await api.post(Endpoints.CUPOM_VALIDAR, { codigo, passageiroId, valorCorrida, categoriaId });
    return data.data;
  },

  // ─── Criação da corrida ───────────────────────────────────────────────────
  // `pagamento` só vem preenchido pra Pix (QR/payload da cobrança real) — os
  // outros métodos já voltam resolvidos (cartão aprovado/recusado direto na
  // resposta via erro; dinheiro/carteira não geram Payment nenhum).
  async createRide(payload: {
    // RN-041 — cotação da estimativa (obrigatória para o passageiro).
    quoteId?: string;
    tenantId: string; passageiroId: string;
    origemEndereco: string; origemLat?: number; origemLng?: number;
    destinoEndereco: string; destinoLat?: number; destinoLng?: number;
    paradas?: RideStopPoint[];
    categoriaId?: string; serviceOptionIds?: string[];
    pagamentoMetodo?: RidePaymentMethod;
    observacaoPassageiro?: string;
    cupomCodigo?: string;
    // Missão Enterprise Gold Final (achado M) — solicitarUpload: data: URLs
    // (foto tirada/selecionada na tela de solicitação); o backend valida
    // conteúdo real e resolve pra URL definitiva (ver CorridasService.create).
    anexos?: string[];
    // TELA-16 / F3-02 — cartão escolhido (senão o servidor usa o principal).
    cartaoId?: string;
  }, idempotencyKey?: string): Promise<{
    id: string; status: string; pagamentoStatus: string;
    // Cartão: resultado real da pré-autorização. Pix é pós-pago (D3) — sem QR aqui.
    pagamento: { status: string; motivoRecusa: string | null } | null;
  }> {
    // RN-051 / T-04 — mesma chave no retry da MESMA tentativa (queda de rede)
    // devolve a mesma corrida, sem cobrar de novo.
    const { data } = await api.post(Endpoints.CORRIDAS, payload, idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined);
    return { ...data.data, pagamento: data.pagamento ?? null };
  },

  // ─── Ciclo de vida pós-solicitação (Confirmação/Pagamento → Procurando
  // Motorista) — polling é sempre a fonte de verdade real (mesmo espírito já
  // usado no lado motorista); o socket (ride.accepted) só acelera.
  async getCorrida(id: string): Promise<RideStatusDto> {
    const { data } = await api.get(Endpoints.CORRIDA_DETALHE(id));
    return data.data;
  },

  async cancelarCorrida(id: string, motivo: string, descricao?: string): Promise<void> {
    await api.patch(Endpoints.CORRIDA_CANCELAR(id), { motivo, descricao });
  },

  // RN-055 — a mesma conta que o cancelar() aplica no servidor (o valor
  // mostrado antes de confirmar é o cobrado).
  async consultarTaxaCancelamento(id: string): Promise<TaxaCancelamentoDto> {
    const { data } = await api.get(Endpoints.CORRIDA_TAXA_CANCELAMENTO(id));
    return data.data;
  },

  // Missão Enterprise Gold Final (achado M) — Regra Operacional
  // `exigirConfirmacaoPassageiro`: sem chamar isto, `iniciar()` (Estado 04,
  // embarque) fica bloqueado pra sempre pro motorista (ver
  // CorridasService.iniciar/confirmarServicoPassageiro).
  async confirmarServicoPassageiro(id: string): Promise<void> {
    await api.patch(Endpoints.CORRIDA_CONFIRMAR_SERVICO_PASSAGEIRO(id));
  },

  // RideActiveScreen — dados reais do motorista/veículo depois do aceite
  // (GET /corridas/:id/motorista, backend/src/corridas/dto/ride-passenger-view.dto.ts).
  async getMotoristaDaCorrida(id: string): Promise<RidePassengerViewDto> {
    const { data } = await api.get(Endpoints.CORRIDA_MOTORISTA(id));
    return data.data;
  },

  // P0-18 — posição inicial do motorista no mapa (null = sem ping recente).
  async getPosicaoMotorista(id: string): Promise<PosicaoMotoristaDto | null> {
    const { data } = await api.get(Endpoints.CORRIDA_MOTORISTA_POSICAO(id));
    return data.data ?? null;
  },

  // F5-02 — null sem posição recente do motorista ou com ele no local.
  async getEta(id: string): Promise<EtaCorrida | null> {
    const { data } = await api.get(Endpoints.CORRIDA_ETA(id));
    return data.data ?? null;
  },
};

// Espelha backend/src/corridas/corrida-ao-vivo.service.ts (PosicaoMotoristaDto).
// RN-055 — GET /corridas/:id/taxa-cancelamento (cancelamento-politica.ts).
export interface TaxaCancelamentoDto {
  cobravel: boolean;
  valor: number;
  /** Fim da janela gratuita (ISO) quando ainda há motorista a caminho. */
  gratisAte: string | null;
  motivo: string;
}

export interface PosicaoMotoristaDto {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  recordedAt: string;
}

export interface RideStatusDto {
  id: string;
  status: 'SOLICITADA' | 'AGUARDANDO_PAGAMENTO' | 'BUSCANDO_MOTORISTA' | 'MOTORISTA_ACEITO' | 'MOTORISTA_A_CAMINHO' | 'MOTORISTA_CHEGOU' | 'EM_ANDAMENTO' | 'FINALIZADA' | 'CANCELADA';
  pagamentoStatus: 'PENDENTE' | 'APROVADO' | 'RECUSADO' | 'ESTORNADO';
  motoristasConvocados: string[] | null;
  motoristaId: string | null;
  veiculoId: string | null;
  origemLat: number | null;
  origemLng: number | null;
  // P0-22 — "Tentar de novo" (NoDriverFoundScreen) repete a mesma rota;
  // GET /corridas/:id já devolvia estes campos da entidade.
  origemEndereco?: string | null;
  destinoEndereco?: string | null;
  destinoLat?: number | null;
  destinoLng?: number | null;
  paradas?: { endereco: string; lat: number | null; lng: number | null }[] | null;
  categoriaId?: string | null;
  pagamentoMetodo?: string | null;
  cancelamentoMotivo: string | null;
  cancelamentoDescricao: string | null;
  // Missão Enterprise Gold Final (achado M) — já vinham na entidade crua
  // devolvida por GET /corridas/:id, só não eram lidos pelo app (ver
  // corrida.entity.ts). `confirmacaoPassageiroPendente` gate o embarque
  // (RideActiveScreen); `aprovacaoOperacionalStatus` gate a busca por
  // motorista (RideTrackingScreen) — sem os dois, uma corrida com algum
  // desses toggles ligados ficava travada sem explicação nenhuma pro app.
  confirmacaoPassageiroPendente: boolean;
  aprovacaoOperacionalStatus: 'NAO_REQUERIDA' | 'PENDENTE' | 'APROVADA' | 'REJEITADA';
}

// Espelha backend/src/corridas/dto/ride-passenger-view.dto.ts.
export interface RidePassengerViewDto {
  // RN-058 — contador e taxa de espera do motorista no local.
  espera?: EsperaEmbarque;
  corridaId: string;
  tenantId: string;
  status: string;
  aceitoAt: string | null;
  arrivedAt: string | null;
  waitingStartedAt: string | null;
  destinoReadyAt: string | null;
  motorista: { id: string; name: string; fotoUrl: string | null; rating: number; totalRides: number; phone: string | null };
  veiculo: { id: string; marca: string; modelo: string; cor: string; placa: string; fotoUrl: string | null } | null;
  categoria: { id: string; name: string; iconUrl: string | null };
  servicos: { id: string; nome: string; icone: string; valorAdicional: number }[];
  origemEndereco: string; origemLat: number | null; origemLng: number | null;
  destinoEndereco: string; destinoLat: number | null; destinoLng: number | null;
  paradas: { endereco: string; lat: number | null; lng: number | null; chegadaAt: string | null; concluidaAt: string | null }[];
  financeiro: { tarifaBase: number; servicosPersonalizados: number; taxasAdicionais: number; total: number };
  // P0-20 / RN-060 — só o passageiro recebe o valor; o motorista digita.
  embarque?: { exigePin: boolean; pin: string | null; exigeCodigo: boolean; codigo: string | null };
}
