// Card 02 — Corrida Aceita. Corpo único de GET /corridas/aceita-atual — mesmo
// espírito de ride-offer.dto.ts (Card 01): tudo que o app do motorista
// precisa pra renderizar o card sem chamada adicional. Estende o shape da
// oferta com o que só faz sentido depois do aceite: telefone do passageiro
// (ligação real), coordenadas de origem/destino (mapa/navegação real) e o
// timestamp do aceite.

export interface RideAcceptedPassengerDto {
  id: string;
  name: string;
  fotoUrl: string | null;
  rating: number;
  totalRides: number;
}

export interface RideAcceptedCategoryDto {
  id: string;
  name: string;
  iconUrl: string | null;
}

export interface RideAcceptedServiceDto {
  id: string;
  nome: string;
  icone: string;
  valorAdicional: number;
}

export interface RideAcceptedMetricsDto {
  distanciaEmbarqueKm: number;
  tempoEmbarqueMin: number;
  // Estados 06–08 — distância/tempo estimados até o DESTINO (não o embarque),
  // usados pelo card "Corrida em Andamento" (Distância restante/Tempo restante).
  distanciaCorridaKm: number;
  tempoCorridaMin: number;
}

export interface RideAcceptedFinancialsDto {
  tarifaBase: number;
  servicosPersonalizados: number;
  taxasAdicionais: number;
  total: number;
}

// Paradas intermediárias — a RideOfferDto (pré-aceite) já expunha isso, mas
// RideAcceptedDto nunca repassava, deixando o app sem visibilidade das
// paradas durante o resto da corrida. `chegadaAt`/`concluidaAt` não são um
// novo CorridaStatus (isso quebraria LIFECYCLE_ORDER/OCUPADO_STATUSES) — são
// um sub-estado dentro de EM_ANDAMENTO, mesmo espírito de `waitingStartedAt`
// dentro de MOTORISTA_CHEGOU.
export interface RideAcceptedParadaDto {
  endereco: string;
  lat: number | null;
  lng: number | null;
  chegadaAt: string | null;
  concluidaAt: string | null;
}

// RN-057 / RN-058 — regra da espera no embarque, a mesma que o servidor
// aplica: tolerância (categoria → tenant), valor por minuto e teto da
// categoria; `taxaEspera` é o valor fechado no embarque (iniciar()), null
// enquanto o passageiro não embarcou.
export interface EsperaEmbarqueDto {
  toleranciaMin: number;
  valorPorMinuto: number;
  maxMinutos: number;
  taxaEspera: number | null;
}

export interface RideAcceptedDto {
  corridaId: string;
  tenantId: string;
  // Motorista.id do próprio motorista logado — poupa o app de resolver isso
  // sozinho só pra poder chamar POST /tracking/location (que exige
  // {driverId, tenantId}) enquanto a corrida aceita está ativa.
  motoristaId: string;
  status: string;
  aceitoAt: string;
  // Estados 03–08 — o app decide qual card renderizar (Aceita / A Caminho /
  // Cheguei / Aguardando / Em Andamento / Finalizar) combinando `status` com
  // estes timestamps, sem precisar de nenhum estado novo em CorridaStatus.
  arrivedAt: string | null;
  waitingStartedAt: string | null;
  destinoReadyAt: string | null;
  // Estado 05 — tempo de espera gratuito (min) configurado pela franquia em
  // Painel Master > Corridas > Configurações (CORRIDAS_CONFIG por tenant,
  // via SettingsService) — nunca fixo em 5min, cada franquia pode ter um
  // valor diferente (ver getConfiguracoesCorridas em CorridasService).
  tempoEsperaGratuitoMinutos: number;
  espera: EsperaEmbarqueDto;
  // RN-061 — telefone real fora do DTO; ligação só por número mascarado.
  ligacaoMascaradaDisponivel: boolean;
  // Estado 02 — tempo (seg) que o Card de Corrida Aceita fica visível antes
  // de recolher sozinho (RideAcceptedContainer.tsx) — mesma configuração por
  // tenant, chave CORRIDAS_CONFIG.tempoCardAceitoSegundos. Antes fixo em
  // CARD_VISIBLE_MS=6000 direto no mobile.
  tempoCardAceitoSegundos: number;
  passageiro: RideAcceptedPassengerDto;
  categoria: RideAcceptedCategoryDto;
  servicos: RideAcceptedServiceDto[];
  origemEndereco: string;
  origemLat: number | null;
  origemLng: number | null;
  destinoEndereco: string;
  destinoLat: number | null;
  destinoLng: number | null;
  paradas: RideAcceptedParadaDto[];
  metricas: RideAcceptedMetricsDto;
  financeiro: RideAcceptedFinancialsDto;
  // P0-20 — quais confirmações o embarque exige; o VALOR do PIN/código nunca
  // vem para o motorista (ele digita o que o passageiro mostrar).
  embarque: { exigePin: boolean; exigeCodigo: boolean };
}
