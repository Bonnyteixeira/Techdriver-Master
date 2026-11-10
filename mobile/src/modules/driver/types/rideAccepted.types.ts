import type { EsperaEmbarque } from '@modules/shared/ride-wait/esperaCorrida';

// Espelha backend/src/corridas/dto/ride-accepted.dto.ts — corpo único de
// GET /corridas/aceita-atual, tudo que o Card 02 (RideAcceptedCard.tsx)
// precisa renderizar.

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
  distanciaCorridaKm: number;
  tempoCorridaMin: number;
}

export interface RideAcceptedFinancialsDto {
  tarifaBase: number;
  servicosPersonalizados: number;
  taxasAdicionais: number;
  total: number;
}

// `chegadaAt`/`concluidaAt` são o sub-estado real da parada dentro de
// EM_ANDAMENTO — não um CorridaStatus novo (ver corrida.entity.ts).
export interface RideAcceptedParadaDto {
  endereco: string;
  lat: number | null;
  lng: number | null;
  chegadaAt: string | null;
  concluidaAt: string | null;
}

// Espelha CorridaStatus (backend/src/corridas/entities/corrida.entity.ts) —
// só os status possíveis pra uma corrida já aceita (MOTORISTA_ACEITO em
// diante). Union em vez de `string` solto: se o backend algum dia emitir um
// valor fora daqui, o TypeScript acusa em `phaseFromRide`
// (RideLifecycleContainer.tsx) em vez de cair silenciosamente no branch
// default por causa de comparação de string sem checagem.
export type RideAcceptedStatus =
  | 'MOTORISTA_ACEITO'
  | 'MOTORISTA_A_CAMINHO'
  | 'MOTORISTA_CHEGOU'
  | 'EM_ANDAMENTO'
  | 'FINALIZADA'
  | 'CANCELADA';

export interface RideAcceptedDto {
  corridaId: string;
  tenantId: string;
  motoristaId: string;
  status: RideAcceptedStatus;
  aceitoAt: string;
  arrivedAt: string | null;
  waitingStartedAt: string | null;
  destinoReadyAt: string | null;
  // Estado 05 — tempo de espera gratuito (min) configurado pela franquia,
  // não mais fixo em 5min (ver WaitingPassengerCard.tsx).
  tempoEsperaGratuitoMinutos: number;
  // RN-057/058 — regra da espera do servidor (tolerância, R$/min, teto) e a
  // taxa fechada no embarque.
  espera?: EsperaEmbarque;
  // Estado 02 — tempo (seg) que o Card de Corrida Aceita fica visível antes
  // de recolher sozinho, configurado pela franquia (ver RideAcceptedContainer.tsx).
  tempoCardAceitoSegundos: number;
  // RN-061 — sem telefone real no DTO; a ligação só sai por número mascarado
  // (false enquanto não há provedor de voz — B-04; o contato é pelo chat).
  ligacaoMascaradaDisponivel?: boolean;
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
  // P0-20 — quais confirmações o embarque exige. O VALOR do PIN/código nunca
  // vem para o motorista: ele digita o que o passageiro mostrar no app dele.
  embarque?: { exigePin: boolean; exigeCodigo: boolean };
}

// Card 02 — Mensagem Rápida (unidirecional, ver backend
// CreateCorridaMensagens1700000066000).
export type CorridaMensagemTexto = 'ESTOU_CHEGANDO' | 'CHEGO_EM_ALGUNS_MINUTOS' | 'ESTOU_NO_LOCAL';

export const MENSAGEM_RAPIDA_LABEL: Record<CorridaMensagemTexto, string> = {
  ESTOU_CHEGANDO: 'Estou chegando',
  CHEGO_EM_ALGUNS_MINUTOS: 'Chego em alguns minutos',
  ESTOU_NO_LOCAL: 'Estou no local',
};
