import { PagamentoMetodo } from '../entities/corrida.entity';

// Split 2 — Tela de Oferta de Corrida fullscreen (app mobile do motorista).
// Corpo único de resposta de GET /corridas/oferta-pendente, contendo tudo que
// a tela (RideOfferScreen.tsx) precisa renderizar sem chamada adicional.
// Nenhum campo aqui é inventado: cada um vem de uma entidade/serviço real já
// existente (ver CorridasService.getOfertaPendente para a montagem).

export interface RideOfferPassengerDto {
  id: string;
  name: string;
  fotoUrl: string | null;
  rating: number;
  totalRides: number;
  // Só os que dá pra derivar honestamente de dados reais hoje —
  // "Cliente Verificado"/"Cliente Corporativo" exigiriam um vínculo que o
  // Passageiro ainda não tem (ver relatório de homologação).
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

// Ganho real do motorista nesta corrida (estimativa pré-corrida — mesmo
// cálculo usado de fato no fechamento, ver BillingPlansService.calculateCommission),
// distinto de `financeiro.total` (o que o PASSAGEIRO paga). Sem isso, a tela
// mostraria o valor cobrado do passageiro como se fosse o repasse do
// motorista, o que costuma ser maior que o real (comissão da plataforma já
// entra na conta aqui).
export interface RideOfferEarningsDto {
  valorMotorista: number;
  comissaoPlataforma: number;
}

export interface RideOfferDto {
  corridaId: string;
  tenantId: string;
  // Motorista/veículo do próprio motorista logado — não dados da corrida.
  // Poupam o app mobile de resolver isso sozinho só pra poder chamar
  // PATCH /corridas/:id/aceitar (que já exige {motoristaId, veiculoId} desde
  // antes do Split 2 — contrato existente, não alterado).
  motoristaId: string;
  veiculoId: string | null;
  expiresAt: string;
  tempoAceiteSeg: number;
  passageiro: RideOfferPassengerDto;
  categoria: RideOfferCategoryDto;
  // Todas as categorias reais e ativas do tenant (catálogo `service_categories`),
  // pro carrossel da tela — o app destaca a que casa com `categoria.id` acima.
  // Não filtra por `Motorista.enabledCategories`: esse campo é uma taxonomia
  // fixa antiga (moto/economico/executivo/suv/taxi) sem relação com o
  // catálogo dinâmico por tenant, então filtrar por ele mentiria a categoria.
  categoriasDisponiveis: RideOfferCategoryDto[];
  servicos: RideOfferServiceDto[];
  // Missão Enterprise Gold Final (achado M) — true quando algum serviço
  // anexado tem `exigirConfirmacaoMotorista` ligado; o app precisa exibir a
  // tela/modal de confirmação e mandar `confirmarServicos: true` no aceite
  // (ver CorridasService.aceitar), senão o backend recusa com 400.
  requerConfirmacaoServicos: boolean;
  origemEndereco: string;
  origemLat: number | null;
  origemLng: number | null;
  destinoEndereco: string;
  destinoLat: number | null;
  destinoLng: number | null;
  // Posição real do motorista (mesmo GPS já usado pra calcular
  // metricas.distanciaEmbarqueKm) — pro mini mapa da oferta plotar
  // motorista→embarque; `null` sem ping de localização ainda.
  motoristaLat: number | null;
  motoristaLng: number | null;
  // Paradas intermediárias — hoje sempre `[]` (nenhum fluxo do passageiro as
  // popula ainda, ver Corrida.paradas), a tela só mostra a seção quando não vazio.
  paradas: { endereco: string }[];
  // Observação livre do passageiro no pedido — `null` quando ausente (hoje,
  // sempre, pelo mesmo motivo de `paradas`).
  observacao: string | null;
  formaPagamento: PagamentoMetodo | null;
  // Derivado de ServiceCategory.allowsIntercity/allowsInterstate (campos
  // reais já cadastrados pela franquia) — 'URBANA' é o default honesto
  // quando nenhum dos dois está marcado, não um valor fixo inventado.
  tipoCorrida: 'URBANA' | 'INTERMUNICIPAL' | 'INTERESTADUAL';
  metricas: RideOfferMetricsDto;
  financeiro: RideOfferFinancialsDto;
  ganhoMotorista: RideOfferEarningsDto;
}
